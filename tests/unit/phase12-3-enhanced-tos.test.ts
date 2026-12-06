import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Phase 12.3 enhanced TOS and competencies", () => {
  it("adds an additive competency and provenance migration", () => {
    const migration = readFileSync("supabase/migrations/202612080001_phase12_3_enhanced_tos_competencies.sql", "utf8");
    expect(migration).toContain("coverage_area_id");
    expect(migration).toContain("competency_lesson_mappings");
    expect(migration).toContain("review_session_competency_sources");
    expect(migration).toContain("competency_attempt_evidence");
  });

  it("seeds only application-defined competencies and explicit regulatory status", () => {
    const migration = readFileSync("supabase/migrations/202612080001_phase12_3_enhanced_tos_competencies.sql", "utf8");
    expect(migration).toContain("'application_defined'");
    expect(migration).toContain("'prc-resolution-02-2024'");
    expect(migration).toContain("'prc-resolution-06-2025'");
    expect(migration).toContain("'unverified'");
  });

  it("preserves assessment source mapping snapshots", () => {
    const migration = readFileSync("supabase/migrations/202612080001_phase12_3_enhanced_tos_competencies.sql", "utf8");
    expect(migration).toContain("source_mapping_snapshot");
    expect(migration).toContain("mapping_verification_status");
    expect(migration).toContain("snapshot_phase12_3_attempt_question");
  });

  it("distinguishes performance evidence from reading completion", () => {
    const overview = readFileSync("src/lib/tos/overview.ts", "utf8");
    expect(overview).toContain("TosCompetencyPerformance");
    expect(overview).toContain("attempted");
    expect(overview).toContain("correct");
    expect(overview).toContain("unanswered");
  });

  it("shows competencies without claiming verified official status", () => {
    const page = readFileSync("src/app/(dashboard)/tos/page.tsx", "utf8");
    const fields = readFileSync("src/components/review/tos-review-fields.tsx", "utf8");
    expect(page).toContain("Application/unverified");
    expect(fields).toContain("Application-defined / unverified");
  });

  it("reconciles the official top-level TOS subjects and amendments", () => {
    const reconciliation = readFileSync("supabase/migrations/202612080002_phase12_3a_official_source_reconciliation.sql", "utf8");
    expect(reconciliation).toContain("'OFFICIAL-'");
    expect(reconciliation).toContain("Introduction to the Criminal Justice System");
    expect(reconciliation).toContain("Professional Conduct and Ethical Standards");
    expect(reconciliation).toContain("prc-resolution-06-2025-criminology-amendment");
    expect(reconciliation).toContain("prc-resolution-07-2025");
  });
});
