import { describe, expect, it } from "vitest";
import { canApproveQuestion, isEligibleLessonRevision, resolveEligibleLessonSources } from "@/lib/learning/source-eligibility";

const lesson = {
  lessonId: "lesson-1",
  moduleId: "module-1",
  status: "published",
  verificationStatus: "verified",
  moduleStatus: "published",
  sourceVersion: 3,
};
const revision = { id: "revision-3", lessonId: "lesson-1", version: 3, revisionStatus: "published" };

describe("academic lesson source eligibility", () => {
  it("accepts only the current verified published lesson revision", () => {
    expect(isEligibleLessonRevision(lesson, revision)).toBe(true);
    expect(isEligibleLessonRevision({ ...lesson, status: "archived" }, revision)).toBe(false);
    expect(isEligibleLessonRevision({ ...lesson, verificationStatus: "pending_verification" }, revision)).toBe(false);
    expect(isEligibleLessonRevision({ ...lesson, moduleStatus: "archived" }, revision)).toBe(false);
    expect(isEligibleLessonRevision(lesson, { ...revision, version: 2 })).toBe(false);
    expect(isEligibleLessonRevision(lesson, { ...revision, revisionStatus: "draft" })).toBe(false);
  });

  it("rejects forged and mismatched required lesson IDs", () => {
    expect(resolveEligibleLessonSources([lesson], [revision], ["lesson-1"])).toHaveLength(1);
    expect(resolveEligibleLessonSources([lesson], [revision], ["forged-id"])).toBeNull();
    expect(resolveEligibleLessonSources([lesson], [{ ...revision, version: 2 }], ["lesson-1"])).toBeNull();
  });
});

describe("academic author-reviewer separation", () => {
  it("allows an independent reviewer and rejects self-approval or unknown authorship", () => {
    expect(canApproveQuestion("author-1", "reviewer-2")).toBe(true);
    expect(canApproveQuestion("author-1", "author-1")).toBe(false);
    expect(canApproveQuestion(null, "reviewer-2")).toBe(false);
  });
});

describe("database migration security controls", () => {
  it("adds immutable revision, current provenance, adaptive eligibility, and reviewer separation guards", async () => {
    const { readFile } = await import("node:fs/promises");
    const migration = await readFile("supabase/migrations/202612180001_academic_content_security_hardening.sql", "utf8");
    expect(migration).toContain("Published lesson revisions are immutable");
    expect(migration).toContain("Current published lesson revision is required for new review provenance");
    expect(migration).toContain("Review source owner must match its review session");
    expect(migration).toContain("Review source snapshot does not match its lesson and revision");
    expect(migration).toContain("Authors cannot approve or publish their own submissions");
    expect(migration).toContain("new.author_id is null");
    expect(migration).toContain("f.source_lesson_revision_id");
    expect(migration).toContain("r.version=l.source_version");
  });

  it("keeps practice and flashcards pinned to immutable revision snapshots", async () => {
    const { readFile } = await import("node:fs/promises");
    const practice = await readFile("src/app/actions/learning.ts", "utf8");
    const flashcards = await readFile("src/app/actions/flashcards.ts", "utf8");
    expect(practice).toContain('.eq("version", lesson.source_version)');
    expect(practice).toContain("snapshot?.knowledge_checks");
    expect(flashcards).toContain('.eq("version",lesson.source_version)');
    expect(flashcards).toContain("snapshot?.knowledge_checks");
    expect(practice).not.toContain("select(\"id,title,knowledge_checks,source_version");
    expect(flashcards).not.toContain("select(\"id,title,knowledge_checks\")");
  });

  it("validates Review Studio provenance and owner-scoped Smart Note sources before saving", async () => {
    const { readFile } = await import("node:fs/promises");
    const source = await readFile("src/app/actions/review-workspace.ts", "utf8");
    expect(source).toContain("resolveEligibleLessonSources(");
    expect(source).toContain("directLessonIds.length");
    expect(source).toContain('.eq("owner_id", context.user.id).eq("status", "approved")');
    expect(source).toContain("selectedModuleIds.some");
    expect(source).toContain("selectedCoverageIds.some");
    expect(source).toContain("if (sources.length)");
    expect(source).not.toContain("...directLessonIds,");
  });
});
