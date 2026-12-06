import { createTrustedServerClient } from "@/lib/supabase/server";
import { MASTERY_MINIMUM_ATTEMPTS, recommendDifficulty } from "@/lib/analytics/phase9";
import { createPhase9SnapshotId } from "@/lib/analytics/snapshot-id";

type MasterySnapshotRow = {
  id: string;
  owner_id: string;
  subject_key: string;
  subject_label: string;
  blueprint_subject_id?: string | null;
  status: "insufficient" | "low" | "developing" | "proficient";
  score: number | null;
  attempted_count: number;
  correct_count: number;
  repeated_mistake_count: number;
  explanation: string;
};

export async function materializePhase9Attempt(ownerId: string, attemptId: string) {
  const trusted = createTrustedServerClient();
  if (!trusted) return { ok: false, error: "trusted_client_unavailable" };

  const { data: attempt, error: attemptError } = await trusted.from("assessment_attempts")
    .select("id,status,review_session_id")
    .eq("id", attemptId).eq("owner_id", ownerId).maybeSingle();
  if (attemptError) return { ok: false, error: `attempt_read_failed:${attemptError.message}` };
  if (!attempt || !["submitted", "expired"].includes(attempt.status)) return { ok: false, error: "assessment_not_finalized" };

  const { data: questions, error: questionError } = await trusted.from("assessment_attempt_questions")
    .select("id,generated_question_id,question_type,subject_label,blueprint_subject_id")
    .eq("attempt_id", attemptId).eq("owner_id", ownerId);
  if (questionError) return { ok: false, error: `questions_read_failed:${questionError.message}` };

  const { data: objectiveScores, error: objectiveScoresError } = await trusted.from("assessment_objective_scores")
    .select("attempt_question_id,answered,is_correct")
    .eq("attempt_id", attemptId).eq("owner_id", ownerId);
  if (objectiveScoresError) return { ok: false, error: `objective_scores_read_failed:${objectiveScoresError.message}` };
  const scoreByQuestion = new Map((objectiveScores ?? []).map((score) => [score.attempt_question_id, score]));
  const objectiveQuestions = (questions ?? []).filter((question) => question.question_type !== "essay");
  if (objectiveQuestions.some((question) => !scoreByQuestion.has(question.id))) {
    return { ok: false, error: "objective_scores_incomplete" };
  }

  for (const question of objectiveQuestions) {
    if (!scoreByQuestion.get(question.id)?.answered) continue;
    const { data, error } = await trusted.rpc("record_phase9_objective_event", {
      p_owner_id: ownerId,
      p_attempt_id: attemptId,
      p_attempt_question_id: question.id,
    });
    if (error) return { ok: false, error: `objective_event_rpc_failed:${error.message}` };
    if (!data?.ok) {
      const reason = data && typeof data.error === "string" ? data.error : "unknown";
      return { ok: false, error: `objective_event_rpc_rejected:${question.id}:${reason}` };
    }
  }

  const [
    { data: events, error: eventsError },
    { data: summaries, error: summariesError },
    { data: preferences, error: preferencesError },
  ] = await Promise.all([
    trusted.from("learning_events").select("correct,occurred_at,subject_key,subject_label,generated_question_id")
      .eq("owner_id", ownerId).eq("event_type", "objective_answer").order("occurred_at", { ascending: false }),
    trusted.from("assessment_subject_summaries").select("subject_key,subject_label,blueprint_subject_id,objective_correct_count,objective_incorrect_count")
      .eq("owner_id", ownerId),
    trusted.from("difficulty_preferences").select("recommended_difficulty,override_difficulty,sample_count").eq("owner_id", ownerId).maybeSingle(),
  ]);
  if (eventsError) return { ok: false, error: `learning_events_read_failed:${eventsError.message}` };
  if (summariesError) return { ok: false, error: `subject_summaries_read_failed:${summariesError.message}` };
  if (preferencesError) return { ok: false, error: `difficulty_preferences_read_failed:${preferencesError.message}` };

  const objectiveEvents = events ?? [];
  const attempted = objectiveEvents.length;
  const correct = objectiveEvents.filter((event) => event.correct).length;
  const recent = objectiveEvents.slice(0, 10);
  const recentCorrect = recent.filter((event) => event.correct).length;
  const repeatedMistakes = new Set(
    objectiveEvents.filter((event) => event.correct === false).map((event) => event.generated_question_id).filter(Boolean),
  ).size;

  let overallStatus: "insufficient" | "low" | "developing" | "proficient";
  let overallScore: number | null;
  if (attempted < MASTERY_MINIMUM_ATTEMPTS) {
    overallStatus = "insufficient";
    overallScore = null;
  } else {
    overallScore = Math.max(0, Math.min(100, Math.round(
      (0.55 * correct / attempted
        + 0.25 * (recent.length ? recentCorrect / recent.length : 0)
        + 0.10 * Math.min(attempted / 20, 1)
        - Math.min(repeatedMistakes * 0.04, 0.18)) * 100,
    )));
    overallStatus = overallScore < 50 ? "low" : overallScore < 75 ? "developing" : "proficient";
  }

  const masterySnapshots: MasterySnapshotRow[] = [{
    id: createPhase9SnapshotId(ownerId, attemptId, "overall"),
    owner_id: ownerId,
    subject_key: "overall",
    subject_label: "Overall objective practice",
    status: overallStatus,
    score: overallScore,
    attempted_count: attempted,
    correct_count: correct,
    repeated_mistake_count: repeatedMistakes,
    explanation: "Computed from finalized objective learning events only; essay evaluations are excluded.",
  }];

  const subjectEvidence = new Map<string, {
    subject_key: string;
    subject_label: string;
    blueprint_subject_id: string | null;
    attempted: number;
    correct: number;
  }>();
  for (const summary of summaries ?? []) {
    const existing = subjectEvidence.get(summary.subject_key);
    const attempted = summary.objective_correct_count + summary.objective_incorrect_count;
    subjectEvidence.set(summary.subject_key, {
      subject_key: summary.subject_key,
      subject_label: summary.subject_label,
      blueprint_subject_id: summary.blueprint_subject_id ?? null,
      attempted: (existing?.attempted ?? 0) + attempted,
      correct: (existing?.correct ?? 0) + summary.objective_correct_count,
    });
  }

  for (const evidence of subjectEvidence.values()) {
    const subjectAttempted = evidence.attempted;
    if (subjectAttempted < MASTERY_MINIMUM_ATTEMPTS) {
      masterySnapshots.push({
        id: createPhase9SnapshotId(ownerId, attemptId, `subject:${evidence.subject_key}`),
        owner_id: ownerId,
        subject_key: evidence.subject_key,
        subject_label: evidence.subject_label,
        blueprint_subject_id: evidence.blueprint_subject_id,
        status: "insufficient",
        score: null,
        attempted_count: subjectAttempted,
        correct_count: evidence.correct,
        repeated_mistake_count: 0,
        explanation: "Insufficient finalized objective evidence.",
      });
      continue;
    }
    const subjectScore = Math.round(evidence.correct / subjectAttempted * 100);
    masterySnapshots.push({
      id: createPhase9SnapshotId(ownerId, attemptId, `subject:${evidence.subject_key}`),
      owner_id: ownerId,
      subject_key: evidence.subject_key,
      subject_label: evidence.subject_label,
      blueprint_subject_id: evidence.blueprint_subject_id,
      status: subjectScore < 50 ? "low" : subjectScore < 75 ? "developing" : "proficient",
      score: subjectScore,
      attempted_count: subjectAttempted,
      correct_count: evidence.correct,
      repeated_mistake_count: 0,
      explanation: "Computed from finalized objective assessment evidence.",
    });
  }

  const { error: snapshotError } = await trusted.from("mastery_snapshots")
    .upsert(masterySnapshots, { onConflict: "id", ignoreDuplicates: true });
  if (snapshotError) return { ok: false, error: `mastery_snapshot_save_failed:${snapshotError.message}` };

  const { data: refreshed, error: refreshError } = await trusted.rpc("refresh_phase9_smart_review", {
    p_owner_id: ownerId,
  });
  if (refreshError) return { ok: false, error: `smart_review_refresh_failed:${refreshError.message}` };
  if (!refreshed?.ok) return { ok: false, error: "smart_review_refresh_rejected" };

  const accuracy = attempted ? correct / attempted : null;
  const recommended = recommendDifficulty(accuracy, attempted,
    preferences?.override_difficulty ?? preferences?.recommended_difficulty ?? "intermediate",
    preferences?.override_difficulty ?? null);
  const { error: preferenceError } = await trusted.from("difficulty_preferences").upsert({
    owner_id: ownerId,
    recommended_difficulty: recommended.difficulty,
    override_difficulty: preferences?.override_difficulty ?? null,
    explanation: recommended.explanation,
    sample_count: attempted,
  }, { onConflict: "owner_id" });
  if (preferenceError) return { ok: false, error: `difficulty_preference_save_failed:${preferenceError.message}` };

  for (const question of questions ?? []) {
    if (question.question_type === "essay") continue;
    const score = scoreByQuestion.get(question.id);
    if (!score || score.is_correct !== false) continue;
    const { error: repetitionError } = await trusted.from("spaced_repetition_items").upsert({
      owner_id: ownerId,
      source_attempt_question_id: question.id,
      subject_key: question.blueprint_subject_id ? String(question.blueprint_subject_id) : `custom:${question.subject_label}`,
      subject_label: question.subject_label,
      interval_index: 0,
      due_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      lapse_count: 1,
    }, { onConflict: "owner_id,source_attempt_question_id" });
    if (repetitionError) return { ok: false, error: `repetition_item_save_failed:${repetitionError.message}` };
  }

  return { ok: true, attempted, correct };
}
