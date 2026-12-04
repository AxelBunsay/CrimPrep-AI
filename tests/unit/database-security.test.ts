import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const profilesMigration = readFileSync("supabase/migrations/202612020003_profiles_backfill.sql", "utf8");
const aiMigration = readFileSync("supabase/migrations/202612020004_ai_generation.sql", "utf8");
const tosMigration = readFileSync("supabase/migrations/202612030002_prc_tos.sql", "utf8");
const assessmentMigration = readFileSync("supabase/migrations/202612030003_phase8_assessment_engine.sql", "utf8");
const phase9Migration = readFileSync("supabase/migrations/202612040001_phase9_adaptive_learning.sql", "utf8");
const phase9IncrementalMigration = readFileSync("supabase/migrations/202612040002_phase9_incremental_completion.sql", "utf8");

describe("database migration security", () => {
  describe("migration-source reconciliation safeguards", () => {
    it("keeps the four reconciled Phase 7 RPC bodies syntactically complete", () => {
      const functionNames = [
        "create_ai_generation_job",
        "reserve_ai_quota",
        "settle_ai_usage",
        "record_ai_provider_attempt",
      ];

      for (const functionName of functionNames) {
        const definition = aiMigration.match(
          new RegExp(`create or replace function public\\.${functionName}\\([\\s\\S]*?\\n\\$\\$;`, "i"),
        )?.[0];
        expect(definition, `${functionName} definition should exist`).toBeDefined();
        expect(definition, `${functionName} should end with the function block terminator`).toMatch(/\bend;\s*\$\$;\s*$/i);
        expect(definition, `${functionName} must not end with a conditional terminator`).not.toMatch(/\bend if;\s*\$\$;\s*$/i);
      }
    });

    it("qualifies outer-table columns in both reconciled Phase 7.5 policies", () => {
      expect(tosMigration).toMatch(/link\.source_reference_id\s*=\s*exam_source_references\.id/i);
      expect(tosMigration).not.toMatch(/link\.source_reference_id\s*=\s*id\b/i);
      expect(tosMigration).toMatch(/c\.blueprint_subject_id\s*=\s*user_material_tos_mappings\.blueprint_subject_id/i);
      expect(tosMigration).not.toMatch(/c\.blueprint_subject_id\s*=\s*blueprint_subject_id\b/i);
    });
  });

  describe("Phase 8 function reconciliation safeguards", () => {
    const getFunctionDefinition = (functionName: string) => {
      const definition = assessmentMigration.match(
        new RegExp(`create or replace function public\\.${functionName}\\([\\s\\S]*?\\n\\$\\$;`, "i"),
      )?.[0];
      if (!definition) throw new Error(`Missing Phase 8 function definition: ${functionName}`);
      return definition;
    };

    it("preserves deployed normalization order", () => {
      expect(getFunctionDefinition("normalize_assessment_text"))
        .toContain("select lower(btrim(regexp_replace(normalize(coalesce(p_value, ''), NFKC), '\\s+', ' ', 'g')));");
    });

    it("validates answer availability before writing and keeps stricter multiple-response bounds", () => {
      const response = getFunctionDefinition("save_assessment_response");
      const keyLookup = response.indexOf("select key.answer_payload");
      const answerKeyGuard = response.indexOf("if answer_payload is null");
      const responseInsert = response.indexOf("insert into public.assessment_responses");
      const scoreCalculation = response.indexOf("score_result := public.score_assessment_objective");

      expect(keyLookup).toBeGreaterThanOrEqual(0);
      expect(answerKeyGuard).toBeGreaterThan(keyLookup);
      expect(scoreCalculation).toBeGreaterThan(answerKeyGuard);
      expect(responseInsert).toBeGreaterThan(scoreCalculation);
      expect(response).toContain("jsonb_array_length(normalized_response) > 8");
      expect(response).toContain("length(btrim(item.value #>> '{}')) not between 1 and 500");
      expect(response).toContain("public.normalize_assessment_text(item.value #>> '{}') = ''");
      expect(response).not.toContain("jsonb_array_length(normalized_response) = 0");
      expect(response).toMatch(/where id = p_attempt_id and owner_id = p_owner_id for update/i);
      expect(response).toContain("where id = p_attempt_question_id and attempt_id = p_attempt_id and owner_id = p_owner_id");
      expect(response).toContain("timer.deadline_at <= clock_timestamp()");

      const unansweredBranch = response.match(
        /if not coalesce\(\(score_result->>'answered'\)::boolean, false\) then([\s\S]*?)end if;/i,
      )?.[1];
      expect(unansweredBranch).toBeDefined();
      expect(unansweredBranch).toContain("delete from public.assessment_objective_scores");
      expect(unansweredBranch).toContain("'saved', true");
      expect(unansweredBranch).not.toContain("'feedback'");
    });

    it("serializes essay evaluation and refreshes summaries after completion", () => {
      const evaluation = getFunctionDefinition("save_assessment_essay_evaluation");
      const attemptLock = evaluation.indexOf("for update of a");
      const evaluationLock = evaluation.indexOf("for update of e");
      const completionUpdate = evaluation.indexOf("update public.assessment_essay_evaluations");
      const summaryRefresh = evaluation.indexOf("perform public.refresh_assessment_summary");

      expect(evaluation).toContain("a.owner_id = p_owner_id");
      expect(evaluation).toContain("q.question_type = 'essay' and a.status in ('submitted', 'expired')");
      expect(evaluation).toContain("p_rubric_results is null");
      expect(evaluation).toContain("p_evaluator_kind is null");
      expect(evaluation).toContain("jsonb_typeof(p_rubric_results) <> 'object'");
      expect(evaluation).toContain("p_evaluator_kind not in ('deterministic_mock', 'provider', 'instructor')");
      expect(evaluation).toContain("evaluation.evaluation_status not in ('pending', 'failed')");
      expect(attemptLock).toBeGreaterThanOrEqual(0);
      expect(evaluationLock).toBeGreaterThan(attemptLock);
      expect(completionUpdate).toBeGreaterThan(evaluationLock);
      expect(summaryRefresh).toBeGreaterThan(completionUpdate);
    });
  });

  it("backfills a null-safe non-empty full name", () => {
    expect(profilesMigration).toContain("coalesce(");
    expect(profilesMigration).toContain("btrim(u.raw_user_meta_data->>'full_name')");
    expect(profilesMigration).toContain("coalesce(u.email, '')");
    expect(profilesMigration).toContain("'Reviewer'");
    expect(profilesMigration).toContain("on conflict (id) do nothing");
  });
  describe("Phase 9 incremental completion migration safeguards", () => {
    it("contains repetition, rescheduling, and Smart Review RPCs", () => {
      expect(phase9IncrementalMigration).toContain("unique (id, owner_id)");
      expect(phase9IncrementalMigration).toContain("create or replace function public.authorize_phase9_repetition");
      expect(phase9IncrementalMigration).toContain("create or replace function public.complete_phase9_repetition");
      expect(phase9IncrementalMigration).toContain("create or replace function public.reschedule_phase9_study_day");
      expect(phase9IncrementalMigration).toContain("create or replace function public.refresh_phase9_smart_review");
      expect(phase9IncrementalMigration).toContain("revoke all on function public.complete_phase9_repetition(uuid, uuid, text, text)");
      expect(phase9IncrementalMigration).toContain("grant execute on function public.complete_phase9_repetition(uuid, uuid, text, text) to service_role");
    });

    it("rejects null outcomes and keeps successful repetition items eligible", () => {
      expect(phase9IncrementalMigration).toContain("p_outcome is null");
      expect(phase9IncrementalMigration).toContain("completed_at = null");
      expect(phase9IncrementalMigration).toContain("phase9_repetition_cycles");
      expect(phase9IncrementalMigration).toContain("review_cycle_not_authorized");
      expect(phase9IncrementalMigration).toContain("v_cycle.cycle_key");
      expect(phase9IncrementalMigration).not.toContain("and cycle_key = cycle_key");
    });

    it("limits Smart Review to due repetition items and latest mastery snapshots", () => {
      expect(phase9IncrementalMigration).toContain("select distinct on (subject_key)");
      expect(phase9IncrementalMigration).toContain("r.due_at <= clock_timestamp()");
    });

    it("returns the actual distinct pending recommendation count", () => {
      expect(phase9IncrementalMigration).toContain("count(distinct recommendation.id)");
      expect(phase9IncrementalMigration).toContain("'pendingRecommendationCount'");
    });

    it("uses row locking and controlled collision responses", () => {
      expect(phase9IncrementalMigration).toContain("pg_advisory_xact_lock");
      expect(phase9IncrementalMigration).toContain("study_day_collision");
    });
  });

  describe("Phase 9 adaptive learning migration safeguards", () => {
    it("creates owner-isolated learning, mastery, repetition, review, and planning tables", () => {
      for (const table of [
        "learning_events", "mastery_snapshots", "difficulty_preferences",
        "spaced_repetition_items", "smart_review_recommendations",
        "study_plans", "study_plan_days",
      ]) expect(phase9Migration).toContain(`create table if not exists public.${table}`);
    });

    it("requires owner RLS and limits ordinary-role writes", () => {
      expect(phase9Migration).toMatch(/alter table public\.learning_events enable row level security/i);
      expect(phase9Migration).toMatch(/create policy "owners read learning events"[\s\S]*owner_id = \(select auth\.uid\(\)\)/i);
      expect(phase9Migration).toMatch(/grant select on public\.learning_events[\s\S]*to authenticated/i);
      expect(phase9Migration).toMatch(/grant update \(override_difficulty\) on public\.difficulty_preferences to authenticated/i);
      expect(phase9Migration).toMatch(/grant insert, update, delete on public\.study_plans, public\.study_plan_days to authenticated/i);
      expect(phase9Migration).not.toMatch(/grant\s+(insert|update|delete)[^;]*learning_events/i);
    });

    it("deduplicates objective learning events by finalized question evidence", () => {
      expect(phase9Migration).toContain("unique (owner_id, event_key)");
      expect(phase9Migration).toContain("'objective:' || p_attempt_id::text");
      expect(phase9Migration).toContain("on conflict (owner_id, event_key) do nothing");
    });

    it("keeps trusted analytics mutation RPCs service-role-only", () => {
      expect(phase9Migration).toContain("create or replace function public.record_phase9_objective_event");
      expect(phase9Migration).toContain("auth.role() is distinct from 'service_role'");
      expect(phase9Migration).toMatch(/revoke all on function public\.record_phase9_objective_event[^;]*authenticated/i);
    });

    it("does not alter PRC subject weights or add unsupported competency records", () => {
      expect(phase9Migration).not.toMatch(/update public\.exam_blueprint_subjects/i);
      expect(phase9Migration).not.toMatch(/insert into public\.exam_competencies/i);
    });
  });
  it("does not grant authenticated mutations on system tables", () => {
    expect(aiMigration).not.toMatch(/grant\s+(insert|update|delete).*to authenticated/i);
    expect(aiMigration).not.toMatch(/create policy .*for (insert|update|delete).*ai_/i);
  });

  it("does not expose answer payloads to authenticated clients", () => {
    expect(aiMigration).not.toMatch(/grant\s+.*generated_question_answers.*to authenticated/i);
    expect(aiMigration).not.toMatch(/create policy .*generated answers.*for select/i);
  });

  it("requires service role for trusted mutation RPCs", () => {
    const rpcNames = [
      "create_ai_generation_job",
      "reserve_ai_quota",
      "settle_ai_usage",
      "record_ai_provider_attempt",
      "finalize_ai_generation",
      "update_ai_generation_status",
      "store_ai_cache",
    ];
    for (const rpcName of rpcNames) {
      expect(aiMigration).toContain(`create or replace function public.${rpcName}`);
      expect(aiMigration).toContain("auth.role() is distinct from 'service_role'");
      expect(aiMigration).toMatch(new RegExp(`revoke execute on function public\\.${rpcName}[^;]*authenticated`, "i"));
    }
  });

  it("uses database deduplication and format/count validation", () => {
    expect(aiMigration).toContain("ai_jobs_active_duplicate_idx");
    expect(aiMigration).toContain("p_format not in ('quiz', 'essay', 'mixed')");
    expect(aiMigration).toContain("Invalid question counts for review format");
  });

  it("validates question, job, session, and source relationships", () => {
    expect(aiMigration).toContain("Question ownership or review-session relationship is invalid");
    expect(aiMigration).toContain("Question source chunks are invalid or not allowed by the job");
    expect(aiMigration).toContain("Source chunks are not owned by the authenticated user");
  });

  it("keeps settled, failed, and reserved requests in quota counting", () => {
    expect(aiMigration).toContain("status in ('reserved', 'settled', 'failed')");
    expect(aiMigration).toContain("make_interval(mins => c.window_minutes)");
  });

  it("uses END IF for PLpgSQL conditionals and END for function boundaries", () => {
    const migrationLines = aiMigration.split(/\r?\n/);
    for (const line of migrationLines) {
      const stripped = line.trim();
      if (/^if\s+.+\bthen\b.*\bend;$/.test(stripped) && !/^if\s+tg_op/.test(stripped)) {
        throw new Error(`Invalid one-line IF closure: ${stripped}`);
      }
    }
  });

  it("prevents direct ready transitions and requires exact settlement matches", () => {
    expect(aiMigration).toContain("p_status = 'ready'");
    expect(aiMigration).toContain("and job_id = p_job_id");
    expect(aiMigration).toContain("and status = 'reserved'");
  });

  it("requires matching reservation evidence for provider attempts", () => {
    expect(aiMigration).toContain("p_reservation_attempt_id uuid");
    expect(aiMigration).toContain("attempt_id = p_reservation_attempt_id");
    expect(aiMigration).toContain("provider_usage->>'dispatched'");
  });

  it("explicitly revokes protected answer access and validates PDF chunks", () => {
    expect(aiMigration).toContain("revoke all on table public.generated_question_answers from public, anon, authenticated");
    expect(aiMigration).toContain("m.material_type = 'pdf'");
    expect(aiMigration).toContain("c.pdf_page_start is not null");
    expect(aiMigration).toContain("c.pdf_page_end is not null");
  });

  it("enforces strict cache and finalization payload arrays", () => {
    expect(aiMigration).toContain("strict public allowlist");
    expect(aiMigration).toContain("jsonb_typeof(p_objective_payloads) <> 'array'");
    expect(aiMigration).toContain("jsonb_array_length(p_objective_payloads)");
  });

  it("prevents duplicate active job reservations", () => {
    expect(aiMigration).toContain("ai_usage_active_job_reservation_idx");
    expect(aiMigration).toContain("where job_id = p_job_id and status = 'reserved'");
  });

  it("validates individual PDF source chunks and cache fingerprints", () => {
    expect(aiMigration).toContain("c.id = any(coalesce(new.source_chunk_ids, '{}'))");
    expect(aiMigration).toContain("p_source_fingerprint is distinct from j.source_fingerprint");
    expect(aiMigration).toContain("jsonb_typeof(p_response_payload->'objectiveCount')");
  });

  it("uses immutable provider attempt accounting", () => {
    expect(aiMigration).toContain("attempt_status text not null");
    if (aiMigration.includes("on conflict (attempt_id) do update")) {
      throw new Error("Provider attempt accounting must not use a no-op conflict update.");
    }
  });

  it("requires eligible generation-job statuses for reservations", () => {
    expect(aiMigration).toContain("j.status in ('queued', 'generating')");
  });

  it("prevents cache answer-key fields", () => {
    expect(aiMigration).toContain("p_response_payload ? 'correctAnswer'");
  });
});

describe("Phase 7.5 PRC TOS migration safeguards", () => {
  it("seeds only the six cited official subject weights totaling 100 percent", () => {
    const seedWeights = [...tosMigration.matchAll(/'([^']+)',\s*'[^']+',\s*(\d+\.\d+)::numeric,\s*\d+::smallint/g)];
    expect(seedWeights.map((match) => [match[1], Number(match[2])])).toEqual([
      ["criminal_law_jurisprudence", 20],
      ["crime_detection_investigation", 20],
      ["criminology", 20],
      ["law_enforcement_administration", 15],
      ["forensic_science", 15],
      ["correctional_administration", 10],
    ]);
    expect(seedWeights.reduce((sum, match) => sum + Number(match[2]), 0)).toBe(100);
    expect(tosMigration).not.toMatch(/insert into public\.exam_competencies/i);
  });

  it("makes official reference tables read-only for ordinary roles", () => {
    expect(tosMigration).toMatch(/enable row level security/i);
    expect(tosMigration).toMatch(/grant select on table public\.exam_blueprints[\s\S]*to authenticated, service_role/i);
    expect(tosMigration).not.toMatch(/grant\s+(?:insert|update|delete)[^;]*public\.exam_(?:blueprints|blueprint_subjects|source_references|competencies)/i);
    expect(tosMigration).toContain("verification_status = 'verified'");
  });

  it("keeps personal material mappings owner-isolated and competency references source-verifiable", () => {
    expect(tosMigration).toMatch(/create policy "owners manage their material TOS mappings"[\s\S]*owner_id = \(select auth\.uid\(\)\)[\s\S]*materials m[\s\S]*m\.owner_id = \(select auth\.uid\(\)\)/i);
    expect(tosMigration).toMatch(/create policy "owners read allocations on their review sessions"[\s\S]*auth\.uid\(\)/i);
    expect(tosMigration).toMatch(/assign_tos_generated_question_reference[\s\S]*security definer[\s\S]*source outside its mapped subject area/i);
    expect(tosMigration).not.toMatch(/generated_question_answers/i);
  });

  it("keeps review allocation writes server-only", () => {
    expect(tosMigration).toMatch(/grant select on table public\.review_session_tos_subjects to authenticated/i);
    expect(tosMigration).toMatch(/grant select, insert, update, delete on table public\.review_session_tos_subjects to service_role/i);
    expect(tosMigration).toMatch(/revoke all on table public\.review_session_tos_subjects from authenticated/i);
    expect(tosMigration).not.toMatch(/grant\s+(?:insert|update|delete)[^;]*public\.review_session_tos_subjects to authenticated/i);
    expect(tosMigration).toContain("assert_verified_competency_has_source");
    expect(tosMigration).toContain("Verified competencies require at least one verified source reference");
    expect(tosMigration).toMatch(/on conflict \(blueprint_code, version\) do nothing/i);
  });
});

describe("Phase 8 assessment migration safeguards", () => {
  it("creates owner-linked attempts, ordered question snapshots, timers, summaries, and mistake history", () => {
    for (const table of [
      "assessment_modes", "assessment_attempts", "assessment_attempt_questions", "assessment_responses",
      "assessment_attempt_answer_keys", "assessment_objective_scores", "assessment_essay_evaluations", "assessment_timers",
      "assessment_summaries", "assessment_subject_summaries", "mistake_review_history",
    ]) expect(assessmentMigration).toContain(`create table if not exists public.${table}`);
    expect(assessmentMigration).toContain("foreign key (review_session_id, owner_id)");
    expect(assessmentMigration).toContain("question_payload ? 'correctAnswer'");
    expect(assessmentMigration).toContain("deadline_at timestamptz not null");
    expect(assessmentMigration).toContain("assessment_attempt_answer_keys");
    expect(assessmentMigration).toContain("essay_unanswered_count integer not null");
  });

  it("keeps all attempt mutations server-only and gates Exam scores until terminal state", () => {
    expect(assessmentMigration).toMatch(/grant select, insert, update, delete on public\.assessment_modes[\s\S]*to service_role/i);
    expect(assessmentMigration).toMatch(/create policy "owners read authorized objective feedback"[\s\S]*a\.status in \('submitted', 'expired'\)[\s\S]*a\.mode_code = 'learning'/i);
    expect(assessmentMigration).toContain("auth.role() is distinct from 'service_role'");
    expect(assessmentMigration).toContain("assessment_attempt_answer_keys answer");
    expect(assessmentMigration).toContain("for update");
    expect(assessmentMigration).toContain("deadline_at <= clock_timestamp()");
    expect(assessmentMigration).toContain("attempt_closed");
  });

  it("uses exact-set scoring and leaves pending essay totals unscored", () => {
    expect(assessmentMigration).toContain("submitted_values = expected_values");
    expect(assessmentMigration).toContain("evaluation_status in ('pending', 'failed')");
    expect(assessmentMigration).toContain("then null");
    expect(assessmentMigration).toContain("evaluation_status in ('pending', 'completed', 'failed', 'unanswered')");
  });

  it("restricts protected-key feedback to Learning responses or submitted attempts", () => {
    expect(assessmentMigration).toMatch(/create policy "owners read authorized objective feedback"[\s\S]*a\.mode_code = 'learning' and answered/i);
    expect(assessmentMigration).toContain("public.generated_question_answers answer");
    expect(assessmentMigration).toMatch(/create policy "owners read submitted essay evaluations"[\s\S]*a.status in \('submitted', 'expired'\)/i);
    expect(assessmentMigration).not.toMatch(/grant\s+(?:insert|update|delete)[^;]*to authenticated/i);
  });
});
