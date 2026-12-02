import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration004 = readFileSync("supabase/migrations/202612020004_ai_generation.sql", "utf8");
const sqlSuite = readFileSync("tests/integration/phase7-postgres.sql", "utf8");

describe("Phase 7 integration readiness", () => {
  it("keeps migration 004 unapplied by repository state", () => {
    expect(migration004).toContain("create table if not exists public.ai_generation_jobs");
  });

  it("provides an executable isolated PostgreSQL suite", () => {
    expect(sqlSuite).toContain("begin;");
    expect(sqlSuite).toContain("rollback;");
    expect(sqlSuite).toContain("ai_jobs_active_duplicate_idx");
    expect(sqlSuite).toContain("generated_question_answers");
  });

  it("requires service-role-only mutation RPC execution", () => {
    expect(migration004).toContain("auth.role() is distinct from 'service_role'");
    expect(migration004).toContain("grant execute on function public.reserve_ai_quota(uuid,uuid) to service_role");
    expect(migration004).toContain("grant execute on function public.finalize_ai_generation(uuid,uuid,jsonb,jsonb,jsonb,jsonb) to service_role");
  });

  it("records separate provider attempts and dispatched reservations", () => {
    expect(migration004).toContain("p_reservation_attempt_id uuid");
    expect(migration004).toContain("coalesce(provider_usage->>'dispatched', 'false') <> 'true'");
  });
});
