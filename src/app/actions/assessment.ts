"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient, createTrustedServerClient } from "@/lib/supabase/server";
import { isPhase7MockGenerationAllowed } from "@/lib/ai/test-mock-gate";
import { DeterministicMockEssayEvaluator } from "@/lib/assessments/essay-evaluation";
import { parseAssessmentResponsePayload } from "@/lib/assessments/response-payload";
import { materializePhase9Attempt } from "@/lib/analytics/materialize";
import { createAssessmentRatingSnapshot } from "@/app/actions/weighted-ratings";

export type AssessmentActionState = {
  error?: string;
  message?: string;
  attemptQuestionId?: string;
  feedback?: {
    answered: boolean;
    isCorrect: boolean | null;
    correctAnswer: unknown;
    correctAnswers: unknown;
    acceptedAlternatives: unknown;
    explanation: string | null;
  };
} | undefined;

const startSchema = z.object({
  reviewSessionId: z.string().uuid(),
  modeCode: z.enum(["learning", "exam"]),
  durationMinutes: z.coerce.number().int().min(1).max(360).optional(),
}).superRefine((value, context) => {
  if (value.modeCode === "exam" && !value.durationMinutes) {
    context.addIssue({ code: "custom", path: ["durationMinutes"], message: "Choose an examination duration." });
  }
});

async function getAssessmentContext() {
  const user = await getAuthenticatedUser();
  if (!user) return null;
  const supabase = await createClient();
  if (!supabase) return null;
  const trusted = createTrustedServerClient();
  if (!trusted) return null;
  return { user, supabase, trusted };
}

export async function startAssessmentAttempt(formData: FormData): Promise<void> {
  const parsed = startSchema.safeParse({
    reviewSessionId: formData.get("reviewSessionId"),
    modeCode: formData.get("modeCode"),
    durationMinutes: formData.get("durationMinutes") || undefined,
  });
  if (!parsed.success) redirect("/review?assessment_error=invalid_configuration");
  const context = await getAssessmentContext();
  if (!context) redirect("/login");
  const { data: session } = await context.supabase.from("review_sessions")
    .select("id").eq("id", parsed.data.reviewSessionId).eq("owner_id", context.user.id).maybeSingle();
  if (!session) redirect(`/review/${parsed.data.reviewSessionId}?assessment_error=not_found`);

  const { data, error } = await context.trusted.rpc("start_assessment_attempt", {
    p_owner_id: context.user.id,
    p_review_session_id: session.id,
    p_mode_code: parsed.data.modeCode,
    p_duration_seconds: parsed.data.modeCode === "exam" ? (parsed.data.durationMinutes ?? 0) * 60 : null,
  });
  if (error || !data?.ok || typeof data.attemptId !== "string") {
    redirect(`/review/${session.id}?assessment_error=${encodeURIComponent(data?.error ?? "start_failed")}`);
  }
  revalidatePath(`/review/${session.id}`);
  redirect(`/assessments/${data.attemptId}`);
}

export async function saveAssessmentResponse(
  _state: AssessmentActionState,
  formData: FormData,
): Promise<AssessmentActionState> {
  const attemptId = z.string().uuid().safeParse(formData.get("attemptId"));
  const questionId = z.string().uuid().safeParse(formData.get("attemptQuestionId"));
  const response = parseAssessmentResponsePayload(formData.get("responsePayload"));
  const flagged = z.enum(["true", "false"]).safeParse(String(formData.get("isFlagged") ?? "false"));
  if (!attemptId.success || !questionId.success || !response.success || !flagged.success) {
    return { error: "The response could not be saved because its data was invalid." };
  }
  const context = await getAssessmentContext();
  if (!context) return { error: "Sign in to save assessment responses." };
  const { data: attempt } = await context.supabase.from("assessment_attempts")
    .select("id,status").eq("id", attemptId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!attempt) return { error: "This assessment attempt is unavailable." };
  if (attempt.status !== "in_progress") return { error: "This assessment has already been submitted." };

  const { data, error } = await context.trusted.rpc("save_assessment_response", {
    p_owner_id: context.user.id,
    p_attempt_id: attemptId.data,
    p_attempt_question_id: questionId.data,
    p_response_payload: response.data,
    p_is_flagged: flagged.data === "true",
  });
  if (error || !data?.ok) {
    return { error: data?.error === "deadline_expired"
      ? "The examination deadline has passed. Your attempt is being submitted."
      : "The response was not saved. Check the connection and try again." };
  }
  if (data.mode === "learning" && data.feedback) {
    return {
      message: "Answer saved.",
      attemptQuestionId: questionId.data,
      feedback: {
        answered: Boolean(data.feedback.answered),
        isCorrect: typeof data.feedback.isCorrect === "boolean" ? data.feedback.isCorrect : null,
        correctAnswer: data.feedback.correctAnswer,
        correctAnswers: data.feedback.correctAnswers,
        acceptedAlternatives: data.feedback.acceptedAlternatives,
        explanation: typeof data.feedback.explanation === "string" ? data.feedback.explanation : null,
      },
    };
  }
  return { message: "Response saved.", attemptQuestionId: questionId.data };
}

export async function submitAssessmentAttempt(formData: FormData): Promise<void> {
  const attemptId = z.string().uuid().safeParse(formData.get("attemptId"));
  const forceExpired = formData.get("forceExpired") === "true";
  if (!attemptId.success) redirect("/review?assessment_error=invalid_attempt");
  const context = await getAssessmentContext();
  if (!context) redirect("/login");
  const { data: attempt } = await context.supabase.from("assessment_attempts")
    .select("id,status").eq("id", attemptId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!attempt) redirect("/review?assessment_error=not_found");
  const { data, error } = await context.trusted.rpc("submit_assessment_attempt", {
    p_owner_id: context.user.id,
    p_attempt_id: attempt.id,
    p_force_expired: forceExpired,
  });
  if (error || !data?.ok) redirect(`/assessments/${attempt.id}?submit_error=${encodeURIComponent(data?.error ?? "submit_failed")}`);
  const materialization = await materializePhase9Attempt(context.user.id, attempt.id);
  await createAssessmentRatingSnapshot(attempt.id);
  revalidatePath("/adaptive");
  if (!materialization.ok && process.env.PLAYWRIGHT_TEST === "true") {
    console.error(`[Phase 9 materialization] ${materialization.error}`);
  }
  revalidatePath(`/assessments/${attempt.id}`);
  redirect(`/assessments/${attempt.id}/results`);
}

export async function evaluatePendingEssays(
  _state: AssessmentActionState,
  formData: FormData,
): Promise<AssessmentActionState> {
  const attemptId = z.string().uuid().safeParse(formData.get("attemptId"));
  const attemptQuestionId = z.string().uuid().safeParse(formData.get("attemptQuestionId"));
  if (!attemptId.success || !attemptQuestionId.success) return { error: "The essay evaluation request was invalid." };
  const context = await getAssessmentContext();
  if (!context) return { error: "Sign in to request essay feedback." };
  if (!isPhase7MockGenerationAllowed()) {
    return { message: "Essay evaluation is pending an approved provider configuration. No provider request was made." };
  }

  const { data: attempt } = await context.supabase.from("assessment_attempts")
    .select("id,status").eq("id", attemptId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!attempt || !["submitted", "expired"].includes(attempt.status)) {
    return { error: "Essay feedback is available only after submission." };
  }
  const { data: question } = await context.trusted.from("assessment_attempt_questions")
    .select("generated_question_id,question_payload,question_type")
    .eq("id", attemptQuestionId.data).eq("attempt_id", attempt.id).eq("owner_id", context.user.id).maybeSingle();
  if (!question || question.question_type !== "essay") return { error: "This essay is not part of the submitted attempt." };
  const { data: evaluation } = await context.trusted.from("assessment_essay_evaluations")
    .select("evaluation_status").eq("attempt_question_id", attemptQuestionId.data).eq("owner_id", context.user.id).maybeSingle();
  if (!evaluation || !["pending", "failed"].includes(evaluation.evaluation_status)) {
    return { message: "No pending essay evaluation is available." };
  }

  const [{ data: response }, { data: answer }] = await Promise.all([
    context.trusted.from("assessment_responses").select("response_payload")
      .eq("attempt_question_id", attemptQuestionId.data).eq("owner_id", context.user.id).maybeSingle(),
    context.trusted.from("assessment_attempt_answer_keys").select("answer_payload")
      .eq("attempt_question_id", attemptQuestionId.data).eq("owner_id", context.user.id).maybeSingle(),
  ]);
  const answerText = typeof response?.response_payload === "string" ? response.response_payload : "";
  const answerPayload = answer?.answer_payload as { expectedKeyConcepts?: string[]; criteria?: string[] } | undefined;
  if (!answerPayload?.expectedKeyConcepts?.length || !answerPayload.criteria?.length) {
    return { error: "The protected essay rubric is unavailable." };
  }

  const result = await new DeterministicMockEssayEvaluator().evaluate({
    prompt: String((question.question_payload as Record<string, unknown>).prompt ?? ""),
    response: answerText,
    expectedKeyConcepts: answerPayload.expectedKeyConcepts,
    criteria: answerPayload.criteria,
  });
  const { data: saved, error } = await context.trusted.rpc("save_assessment_essay_evaluation", {
    p_owner_id: context.user.id,
    p_attempt_question_id: attemptQuestionId.data,
    p_score: result.score,
    p_feedback: result.feedback,
    p_rubric_results: result.rubricResults,
    p_evaluator_kind: "deterministic_mock",
    p_evaluator_model: "concept-coverage-v1",
  });
  if (error || !saved?.ok) return { error: "Essay feedback could not be saved." };
  revalidatePath(`/assessments/${attempt.id}/results`);
  return { message: "Deterministic mock feedback saved. It is not official PRC grading." };
}

export async function recordMistakeReview(formData: FormData): Promise<void> {
  const attemptId = z.string().uuid().safeParse(formData.get("attemptId"));
  const questionId = z.string().uuid().safeParse(formData.get("attemptQuestionId"));
  if (!attemptId.success || !questionId.success) return;
  const context = await getAssessmentContext();
  if (!context) return;
  const { data, error } = await context.trusted.rpc("record_mistake_review", {
    p_owner_id: context.user.id,
    p_attempt_id: attemptId.data,
    p_attempt_question_id: questionId.data,
    p_review_note: null,
  });
  if (!error && data?.ok) revalidatePath(`/assessments/${attemptId.data}/results`);
}
