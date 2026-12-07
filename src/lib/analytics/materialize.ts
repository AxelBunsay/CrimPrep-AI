import { loadAdaptiveForOwner } from "@/lib/analytics/adaptive-context";
import { createTrustedServerClient } from "@/lib/supabase/server";
import { recommendDifficulty } from "@/lib/analytics/phase9";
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

  // Keep legacy immutable snapshots compatible, using the canonical evidence model.
  let adaptive: Awaited<ReturnType<typeof loadAdaptiveForOwner>>;
  try { adaptive = await loadAdaptiveForOwner(ownerId); }
  catch { return { ok: false, error: "adaptive_evidence_unavailable" }; }
  const { analysis } = adaptive;
  const overall = analysis.analyses.find(a => a.kind === "overall")!;
  const attempted = overall.unique;
  const correct = Math.round((overall.accuracy ?? 0) * attempted);
  const { data: preferences, error: preferencesError } = await trusted.from("difficulty_preferences")
    .select("recommended_difficulty,override_difficulty,sample_count").eq("owner_id", ownerId).maybeSingle();
  if (preferencesError) return { ok: false, error: "difficulty_preferences_read_failed" };
  const masterySnapshots: MasterySnapshotRow[] = analysis.analyses
    .filter(a => a.kind === "overall" || (a.kind === "subject" && a.observedAnswers > 0))
    .map(a => ({
      id: createPhase9SnapshotId(ownerId, attemptId, a.kind === "overall" ? "overall" : `subject:${a.id}`),
      owner_id: ownerId,
      subject_key: a.kind === "overall" ? "overall" : a.id,
      subject_label: a.label,
      blueprint_subject_id: a.subjectId,
      status: a.category === "exploratory" ? "insufficient" : a.state === "demonstrated_weakness" ? "low" : a.state === "established_practice_proficiency" ? "proficient" : "developing",
      score: a.category === "exploratory" ? null : Math.round(a.recentAccuracy! * 100),
      attempted_count: a.unique,
      correct_count: Math.round((a.accuracy ?? 0) * a.unique),
      repeated_mistake_count: a.recurring,
      explanation: `${analysis.version}: ${a.state}. Score is observed recent accuracy, not estimated licensure readiness. ${a.explanation}`,
    }));

  const { error: snapshotError } = await trusted.from("mastery_snapshots")
    .upsert(masterySnapshots, { onConflict: "id", ignoreDuplicates: true });
  if (snapshotError) return { ok: false, error: `mastery_snapshot_save_failed:${snapshotError.message}` };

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
    }, { onConflict: "owner_id,source_attempt_question_id", ignoreDuplicates: true });
    if (repetitionError) return { ok: false, error: `repetition_item_save_failed:${repetitionError.message}` };
  }

  return { ok: true, attempted, correct };
}
