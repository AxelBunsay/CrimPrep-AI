import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTrustedServerClient } from "@/lib/supabase/server";
import { materializePhase9Attempt } from "@/lib/analytics/materialize";

vi.mock("@/lib/supabase/server", () => ({
  createTrustedServerClient: vi.fn(),
}));

type QueryResult = {
  data: unknown;
  error: { message: string } | null;
};

function createClient(snapshotError: QueryResult["error"] = null, adaptiveError: QueryResult["error"] = null) {
  const calls: string[] = [];
  const savedSnapshots: Array<{
    subject_key: string;
    status: string;
    attempted_count: number;
  }> = [];
  const questions = Array.from({ length: 5 }, (_, index) => ({
    id: `attempt-question-${index}`,
    generated_question_id: `generated-question-${index}`,
    question_type: "multiple_choice",
    subject_label: "Phase11 first qualifying subject",
    blueprint_subject_id: null,
  }));
  const scores = questions.map((question) => ({
    attempt_question_id: question.id,
    answered: true,
    is_correct: false,
  }));
  const events = questions.map((question, index) => ({
    correct: false,
    occurred_at: `2026-12-04T10:0${index}:00.000Z`,
    subject_key: "custom:Phase11 first qualifying subject",
    subject_label: "Phase11 first qualifying subject",
    generated_question_id: question.generated_question_id,
  }));
  const client = {
    from(table: string) {
      const result: QueryResult = {
        data: table === "assessment_attempts"
          ? { id: "attempt-1", status: "submitted", review_session_id: "review-1" }
          : table === "assessment_attempt_questions"
            ? questions
            : table === "assessment_objective_scores"
              ? scores
              : table === "learning_events"
                ? events
                : table === "assessment_subject_summaries"
                  ? [{
                    subject_key: "custom:Phase11 first qualifying subject",
                    subject_label: "Phase11 first qualifying subject",
                    blueprint_subject_id: null,
                    objective_correct_count: 0,
                    objective_incorrect_count: 5,
                  }]
                  : [],
        error: null,
      };
      const query = {
        select() {
          return query;
        },
        eq() {
          return query;
        },
        order() {
          return query;
        },
        maybeSingle() {
          return Promise.resolve({
            data: table === "assessment_attempts" ? result.data : null,
            error: null,
          });
        },
        upsert(values: unknown) {
          calls.push(`upsert:${table}`);
          if (table === "mastery_snapshots") {
            savedSnapshots.push(...values as typeof savedSnapshots);
          }
          return Promise.resolve({
            data: null,
            error: table === "mastery_snapshots" ? snapshotError : null,
          });
        },
        then(onfulfilled?: (value: QueryResult) => unknown) {
          return Promise.resolve(result).then(onfulfilled);
        },
      };
      return query;
    },
    async rpc(name: string) {
      calls.push(`rpc:${name}`);
      if (name === "read_adaptive_bundle" && adaptiveError) return {data:null, error:adaptiveError};
      if (name === "read_adaptive_bundle") return {data: {
        asOf: "2026-12-04T11:00:00.000Z", syntheticOwner: false,
        events: questions.map((q, i) => ({id:q.id, attemptId:"attempt-1", identity:q.generated_question_id, revisionIds:[], at:events[i].occurred_at, outcome:"incorrect", subjectId:null, coverageId:null, competencyId:null, bloomId:null, lessonIds:[], synthetic:false, mode:"learning", source:"regular_assessment"})),
        subjects:[], coverage:[], competencies:[], blooms:[], lessons:[], flashcards:[], notes:[], plan:null,
      }, error:null};
      return { data: { ok: true }, error: null };
    },
  };

  return { calls, client, savedSnapshots };
}

describe("materializePhase9Attempt canonical snapshot compatibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("persists canonical distinct evidence without classifying a single attempt as weakness", async () => {
    const { calls, client, savedSnapshots } = createClient();
    vi.mocked(createTrustedServerClient).mockReturnValue(client as never);

    const result = await materializePhase9Attempt("owner-1", "attempt-1");

    expect(result).toMatchObject({ ok: true, attempted: 5, correct: 0 });
    expect(savedSnapshots).toContainEqual(expect.objectContaining({
      subject_key: "overall",
      status: "insufficient",
      attempted_count: 5,
    }));
    expect(calls.indexOf("upsert:mastery_snapshots")).toBeGreaterThanOrEqual(0);
    expect(calls.indexOf("upsert:difficulty_preferences"))
      .toBeGreaterThan(calls.indexOf("upsert:mastery_snapshots"));
  });

  it("does not update preferences when mastery snapshot persistence fails", async () => {
    const { calls, client } = createClient({ message: "write failed" });
    vi.mocked(createTrustedServerClient).mockReturnValue(client as never);

    const result = await materializePhase9Attempt("owner-1", "attempt-1");

    expect(result).toEqual({ ok: false, error: "mastery_snapshot_save_failed:write failed" });
    expect(calls).toContain("upsert:mastery_snapshots");
    expect(calls).not.toContain("upsert:difficulty_preferences");
  });
  it("fails closed without a fabricated snapshot when canonical evidence is unavailable", async () => {
    const { client, calls } = createClient(null, {message:"unavailable"});
    vi.mocked(createTrustedServerClient).mockReturnValue(client as never);
    expect(await materializePhase9Attempt("owner-1", "attempt-1")).toEqual({ok:false,error:"adaptive_evidence_unavailable"});
    expect(calls).not.toContain("upsert:mastery_snapshots");
    expect(calls).not.toContain("upsert:difficulty_preferences");
  });

});
