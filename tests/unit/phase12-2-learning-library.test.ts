import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Phase 12.2 digital learning library migration", () => {
  const migration = readFileSync("supabase/migrations/202612050001_phase12_2_digital_learning_library.sql", "utf8");

  it("defines shared catalog and private learning tables", () => {
    for (const table of [
      "learning_coverage_areas", "learning_modules", "learning_lessons", "lesson_revisions",
      "academic_references", "lesson_references", "lesson_source_mappings",
      "user_lesson_progress", "user_lesson_bookmarks", "user_lesson_notes",
    ]) expect(migration).toContain(`public.${table}`);
  });

  it("keeps shared content read-only and private data owner-scoped", () => {
    expect(migration).toContain("published lessons are readable");
    expect(migration).toContain("lesson progress is owner readable");
    expect(migration).toContain("lesson bookmarks are owner readable");
    expect(migration).toContain("lesson notes are owner readable");
  });

  it("seeds six substantive CLJ coverage areas and one published lesson per area", () => {
    expect(migration.match(/'human-rights-education'/g)?.length).toBeGreaterThanOrEqual(3);
    for (const slug of ["human-rights-education", "criminal-law-concepts", "criminal-liability", "criminal-evidence", "criminal-procedure", "special-penal-laws"]) {
      expect(migration).toContain(`'${slug}'`);
    }
  });

  it("includes the remaining 31 coverage migration with all expected subject prefixes", () => {
    const remaining = readFileSync("supabase/migrations/202612050002_phase12_2_remaining_coverage.sql", "utf8");
    for (const prefix of ["lea-", "cdi-", "fs-", "crim-", "ca-"]) expect(remaining).toContain(prefix);
    expect(remaining).toContain("on conflict (blueprint_subject_id,slug) do update");
  });

  it("includes CLJ expansion and lesson-practice RPC migrations", () => {
    const clj = readFileSync("supabase/migrations/202612060002_phase12_2b_clj_lessons.sql", "utf8");
    const rpc = readFileSync("supabase/migrations/202612060003_phase12_2b_lesson_practice_rpc.sql", "utf8");
    expect(clj).toContain("Principles and Conceptual Foundations");
    expect(rpc).toContain("create_lesson_practice");
    expect(rpc).toContain("security definer");
    expect(rpc).toContain("gradingStatus");
    expect(rpc).toContain("protected");

    const subjectRpc = readFileSync("supabase/migrations/202612060004_phase12_2b_subject_mapping.sql", "utf8");
    expect(subjectRpc).toContain("subjectLabel");
    expect(subjectRpc).toContain("blueprintSubjectId");
    expect(subjectRpc).toContain("competency_id");

    const selectionRpc = readFileSync("supabase/migrations/202612060010_phase12_2b_selection_practice.sql", "utf8");
    expect(selectionRpc).toContain("create_lesson_selection_practice");
    expect(selectionRpc).toContain("provenance");
  });

  it("uses idempotent conflict handling for shared catalog seeds", () => {
    expect(migration).toContain("on conflict (blueprint_subject_id, slug) do update");
    expect(migration).toContain("on conflict (coverage_area_id, slug) do update");
  });
});
