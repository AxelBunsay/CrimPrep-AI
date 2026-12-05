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

function createClient(snapshotError: QueryResult["error"] = null) {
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
      return { data: { ok: true }, error: null };
    },
  };

  return { calls, client, savedSnapshots };
}

describe("materializePhase9Attempt Smart Review ordering", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("refreshes Smart Review after mastery snapshots are persisted", async () => {
    const { calls, client, savedSnapshots } = createClient();
    vi.mocked(createTrustedServerClient).mockReturnValue(client as never);

    const result = await materializePhase9Attempt("owner-1", "attempt-1");

    expect(result).toMatchObject({ ok: true, attempted: 5, correct: 0 });
    expect(savedSnapshots).toContainEqual(expect.objectContaining({
      subject_key: "custom:Phase11 first qualifying subject",
      status: "low",
      attempted_count: 5,
    }));
    expect(calls.indexOf("upsert:mastery_snapshots")).toBeGreaterThanOrEqual(0);
    expect(calls.indexOf("rpc:refresh_phase9_smart_review"))
      .toBeGreaterThan(calls.indexOf("upsert:mastery_snapshots"));
  });

  it("does not refresh Smart Review when mastery snapshot persistence fails", async () => {
    const { calls, client } = createClient({ message: "write failed" });
    vi.mocked(createTrustedServerClient).mockReturnValue(client as never);

    const result = await materializePhase9Attempt("owner-1", "attempt-1");

    expect(result).toEqual({ ok: false, error: "mastery_snapshot_save_failed:write failed" });
    expect(calls).toContain("upsert:mastery_snapshots");
    expect(calls).not.toContain("rpc:refresh_phase9_smart_review");
  });
});
