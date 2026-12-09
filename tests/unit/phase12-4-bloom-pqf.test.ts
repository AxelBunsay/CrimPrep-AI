import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Phase 12.4 Bloom and PQF integration", () => {
  it("defines the six Bloom cognitive levels and three PQF domains", () => {
    const migration = readFileSync("supabase/migrations/202612080003_phase12_4_bloom_pqf.sql", "utf8");
    for (const level of ["remembering","understanding","applying","analyzing","evaluating","creating"]) {
      expect(migration).toContain(`'${level}'`);
    }
    for (const domain of ["knowledge_skills_values","application","degree_of_independence"]) {
      expect(migration).toContain(`'${domain}'`);
    }
  });

  it("adds deterministic lesson and knowledge-check classification provenance", () => {
    const migration = readFileSync("supabase/migrations/202612080003_phase12_4_bloom_pqf.sql", "utf8");
    expect(migration).toContain("lesson_cognitive_mappings");
    expect(migration).toContain("lesson_knowledge_check_mappings");
    expect(migration).toContain("suggest_bloom_level");
    expect(migration).toContain("application-classifier-v1");
  });

  it("preserves Bloom snapshots on generated and attempt questions", () => {
    const migration = readFileSync("supabase/migrations/202612080003_phase12_4_bloom_pqf.sql", "utf8");
    expect(migration).toContain("bloom_source_snapshot");
    expect(migration).toContain("snapshot_generated_question_bloom");
    expect(migration).toContain("snapshot_assessment_attempt_bloom");
  });

  it("adds owner-scoped cognitive-level evidence", () => {
    const migration = readFileSync("supabase/migrations/202612080003_phase12_4_bloom_pqf.sql", "utf8");
    expect(migration).toContain("bloom_attempt_evidence");
    expect(migration).toContain("owner bloom evidence");
  });

  it("adds cognitive filters and analytics surfaces", () => {
    const review = readFileSync("src/components/review/review-studio-form.tsx", "utf8");
    const analytics = readFileSync("src/app/(dashboard)/analytics/page.tsx", "utf8");
    expect(review).toContain("Bloom cognitive-level filter");
    expect(analytics).toContain("Bloom cognitive-level performance");
  });

  it("adds 2026 PQF reconciliation without replacing RA 10968 baseline data", () => {
    const reconciliation = readFileSync("supabase/migrations/202612090002_phase12_4a_pqf_reconciliation.sql", "utf8");
    expect(reconciliation).toContain("ra10968-baseline");
    expect(reconciliation).toContain("2026-revision-pending");
    expect(reconciliation).toContain("prc-pqf-2026-orientation");
    expect(reconciliation).toContain("tesda-pqf-2026-overhaul");
  });
});
