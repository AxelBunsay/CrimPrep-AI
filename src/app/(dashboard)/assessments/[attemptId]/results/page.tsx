import { MockResults } from "@/components/mock-exams/results";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AssessmentResults, type AssessmentResultQuestion } from "@/components/review/assessment-results";
import { AppShell } from "@/components/layout/app-shell";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";

export default function AssessmentResultsPage({ params }: { params: Promise<{ attemptId: string }> }) {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center bg-background"><p className="text-sm text-secondary">Loading results...</p></main>}><AssessmentResultsContent params={params} /></Suspense>;
}

async function AssessmentResultsContent({ params }: { params: Promise<{ attemptId: string }> }) {
  await connection();
  const { attemptId } = await params;
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");
  const { data: attempt } = await supabase.from("assessment_attempts")
    .select("id,review_session_id,mode_code,status,submission_reason,started_at,submitted_at")
    .eq("id", attemptId).eq("owner_id", user.id).maybeSingle();
  if (!attempt) redirect("/review?assessment_error=unavailable");
  if (attempt.status === "in_progress") redirect(`/assessments/${attempt.id}`);

  const [summaryResult, questionResult, responseResult, scoreResult, essayResult, subjectResult, mistakeResult, profileResult, sessionResult, ratingResult] = await Promise.all([
    supabase.from("assessment_summaries").select("*").eq("attempt_id", attempt.id).eq("owner_id", user.id).maybeSingle(),
    supabase.from("assessment_attempt_questions").select("id,question_order,question_type,question_payload,subject_label,possible_points")
      .eq("attempt_id", attempt.id).eq("owner_id", user.id).order("question_order"),
    supabase.from("assessment_responses").select("attempt_question_id,response_payload,is_flagged")
      .eq("attempt_id", attempt.id).eq("owner_id", user.id),
    supabase.from("assessment_objective_scores").select("attempt_question_id,answered,is_correct,earned_points,possible_points,revealed_correct_answer,explanation,accepted_alternatives")
      .eq("attempt_id", attempt.id).eq("owner_id", user.id),
    supabase.from("assessment_essay_evaluations").select("attempt_question_id,evaluation_status,score,possible_points,rubric_results,feedback,evaluator_kind")
      .eq("attempt_id", attempt.id).eq("owner_id", user.id),
    supabase.from("assessment_subject_summaries").select("subject_label,objective_correct_count,objective_incorrect_count,objective_unanswered_count,objective_score,objective_possible,essay_score,essay_possible,essay_pending_count,essay_unanswered_count")
      .eq("attempt_id", attempt.id).eq("owner_id", user.id).order("subject_label"),
    supabase.from("mistake_review_history").select("attempt_question_id,reviewed_at,created_at")
      .eq("attempt_id", attempt.id).eq("owner_id", user.id).order("created_at", { ascending: false }),
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase.from("review_sessions").select("title,review_mode,exam_blueprint_id")
      .eq("id", attempt.review_session_id).eq("owner_id", user.id).maybeSingle(),
    supabase.from("assessment_rating_snapshots").select("id,complete,overall_rating").eq("attempt_id", attempt.id).eq("owner_id", user.id).limit(1).maybeSingle(),
  ]);
  const responseMap = new Map((responseResult.data ?? []).map((row) => [row.attempt_question_id, row]));
  const scoreMap = new Map((scoreResult.data ?? []).map((row) => [row.attempt_question_id, row]));
  const essayMap = new Map((essayResult.data ?? []).map((row) => [row.attempt_question_id, row]));
  const mistakesByQuestion = new Map<string, number>();
  for (const mistake of mistakeResult.data ?? []) mistakesByQuestion.set(mistake.attempt_question_id, (mistakesByQuestion.get(mistake.attempt_question_id) ?? 0) + 1);
  const questions: AssessmentResultQuestion[] = (questionResult.data ?? []).map((question) => ({
    id: question.id,
    questionOrder: question.question_order,
    questionType: question.question_type,
    questionPayload: question.question_payload as Record<string, unknown>,
    subjectLabel: question.subject_label,
    possiblePoints: Number(question.possible_points),
    responsePayload: responseMap.get(question.id)?.response_payload ?? null,
    isFlagged: responseMap.get(question.id)?.is_flagged ?? false,
    objectiveScore: scoreMap.get(question.id) ? {
      answered: scoreMap.get(question.id)!.answered,
      isCorrect: scoreMap.get(question.id)!.is_correct,
      earnedPoints: Number(scoreMap.get(question.id)!.earned_points),
      possiblePoints: Number(scoreMap.get(question.id)!.possible_points),
      correctAnswer: scoreMap.get(question.id)!.revealed_correct_answer,
      explanation: scoreMap.get(question.id)!.explanation,
      acceptedAlternatives: scoreMap.get(question.id)!.accepted_alternatives,
    } : null,
    essayEvaluation: essayMap.get(question.id) ? {
      status: essayMap.get(question.id)!.evaluation_status,
      score: essayMap.get(question.id)!.score === null ? null : Number(essayMap.get(question.id)!.score),
      possiblePoints: Number(essayMap.get(question.id)!.possible_points),
      rubricResults: essayMap.get(question.id)!.rubric_results as Record<string, unknown> | null,
      feedback: essayMap.get(question.id)!.feedback,
      evaluatorKind: essayMap.get(question.id)!.evaluator_kind,
    } : null,
    mistakeReviewCount: mistakesByQuestion.get(question.id) ?? 0,
  }));
  const fullName = profileResult.data?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";

  return <AppShell fullName={fullName} email={user.email}>
    <div className="mx-auto max-w-6xl px-4 pt-5 text-sm text-secondary">{ratingResult.data ? "A simulated practice rating is available in Learning Analytics." : "A weighted practice rating is not available for this assessment; subject mapping or rating services may be incomplete."}</div>
    <MockResults attemptId={attempt.id} ownerId={user.id} />
    <AssessmentResults attempt={{ ...attempt, sessionTitle: sessionResult.data?.title ?? "Assessment" }}
      summary={summaryResult.data} questions={questions} subjects={subjectResult.data ?? []} />
  </AppShell>;
}