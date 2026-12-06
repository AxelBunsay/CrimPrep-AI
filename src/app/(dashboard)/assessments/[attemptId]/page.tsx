import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AssessmentPlayer, type AssessmentPlayerQuestion } from "@/components/review/assessment-player";
import { AppShell } from "@/components/layout/app-shell";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";

export default function AssessmentAttemptPage({ params }: { params: Promise<{ attemptId: string }> }) {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center bg-background"><p className="text-sm text-secondary">Loading assessment...</p></main>}><AssessmentAttemptContent params={params} /></Suspense>;
}

// Sample request time after connection() for the display clock; PostgreSQL enforces deadlines.
async function readServerTime() { return Date.now(); }

async function AssessmentAttemptContent({ params }: { params: Promise<{ attemptId: string }> }) {
  await connection();
  const serverNow = await readServerTime();
  const { attemptId } = await params;
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const supabase = await createClient();
  if (!supabase) redirect("/login?auth_error=configuration");

  const { data: attempt } = await supabase.from("assessment_attempts")
    .select("id,owner_id,review_session_id,mode_code,status,started_at")
    .eq("id", attemptId).eq("owner_id", user.id).maybeSingle();
  if (!attempt) redirect("/review?assessment_error=unavailable");
  if (attempt.status !== "in_progress") redirect(`/assessments/${attempt.id}/results`);

  const [{ data: questionRows }, { data: responseRows }, { data: timer }, { data: profile }] = await Promise.all([
    supabase.from("assessment_attempt_questions")
      .select("id,question_order,question_type,question_payload,subject_label,possible_points")
      .eq("attempt_id", attempt.id).eq("owner_id", user.id).order("question_order"),
    supabase.from("assessment_responses").select("attempt_question_id,response_payload,is_flagged")
      .eq("attempt_id", attempt.id).eq("owner_id", user.id),
    supabase.from("assessment_timers").select("deadline_at")
      .eq("attempt_id", attempt.id).eq("owner_id", user.id).maybeSingle(),
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);
  const { data: mockExam } = await supabase.from("mock_examinations").select("attempt_id").eq("attempt_id",attempt.id).eq("owner_id",user.id).maybeSingle();
  const { data: scoreRows } = attempt.mode_code === "learning"
    ? await supabase.from("assessment_objective_scores")
      .select("attempt_question_id,is_correct,revealed_correct_answer,explanation,accepted_alternatives")
      .eq("attempt_id", attempt.id).eq("owner_id", user.id)
    : { data: [] };
  if (!questionRows?.length) redirect(`/review/${attempt.review_session_id}`);

  const responsesByQuestion = new Map((responseRows ?? []).map((response) => [response.attempt_question_id, response]));
  const scoresByQuestion = new Map((scoreRows ?? []).map((score) => [score.attempt_question_id, score]));
  const questions: AssessmentPlayerQuestion[] = questionRows.map((question) => {
    const response = responsesByQuestion.get(question.id);
    const score = scoresByQuestion.get(question.id);
    return {
      id: question.id,
      questionOrder: question.question_order,
      questionType: question.question_type,
      questionPayload: question.question_payload as Record<string, unknown>,
      subjectLabel: question.subject_label,
      possiblePoints: Number(question.possible_points),
      responsePayload: response?.response_payload as AssessmentPlayerQuestion["responsePayload"] ?? null,
      isFlagged: response?.is_flagged ?? false,
      isCorrect: score?.is_correct ?? null,
      revealedCorrectAnswer: score?.revealed_correct_answer ?? null,
      explanation: score?.explanation ?? null,
    };
  });
  const fullName = profile?.full_name || user.user_metadata.full_name || user.email?.split("@")[0] || "Reviewer";

  return <AppShell fullName={fullName} email={user.email}>
    <AssessmentPlayer attemptId={attempt.id} mode={attempt.mode_code as "learning" | "exam"}
      deadlineAt={timer?.deadline_at ?? null} questions={questions} mockExam={Boolean(mockExam)} serverNow={mockExam ? serverNow : undefined} />
  </AppShell>;
}