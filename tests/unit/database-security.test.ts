import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const profilesMigration = readFileSync("supabase/migrations/202612020003_profiles_backfill.sql", "utf8");
const aiMigration = readFileSync("supabase/migrations/202612020004_ai_generation.sql", "utf8");

describe("database migration security", () => {
  it("backfills a null-safe non-empty full name", () => {
    expect(profilesMigration).toContain("coalesce(");
    expect(profilesMigration).toContain("btrim(u.raw_user_meta_data->>'full_name')");
    expect(profilesMigration).toContain("coalesce(u.email, '')");
    expect(profilesMigration).toContain("'Reviewer'");
    expect(profilesMigration).toContain("on conflict (id) do nothing");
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
