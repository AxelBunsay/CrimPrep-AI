import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/202612200001_lesson_academic_review_workflow.sql", "utf8");
const page = readFileSync("src/app/(dashboard)/lesson-review/page.tsx", "utf8");
const actions = readFileSync("src/app/actions/lesson-academic-review.ts", "utf8");

describe("lesson academic review workflow", () => {
  it("binds decisions and append-only events to an immutable revision hash", () => {
    expect(migration).toContain("content_sha256 text not null");
    expect(migration).toContain("learning_content_review_events");
    expect(migration).toContain("Lesson review events are append-only");
    expect(migration).toContain("Lesson review identity and content version are immutable");
    expect(migration).toContain("Reviewed content hash changed");
  });

  it("enforces independent roles, explicit decisions and expected state versions in SQL", () => {
    for (const transition of ["submit", "resubmit", "approve", "reject", "request_revision", "assign", "publish"]) expect(migration).toContain(`'${transition}'`);
    expect(migration).toContain("Authors cannot review their own lesson");
    expect(migration).toContain("Reviewer is not assigned to this submission");
    expect(migration).toContain("p_expected");
    expect(migration).toContain("Only latest approved revision may be published");
    expect(migration).toContain("Trusted server required");
  });

  it("keeps learner revisions restricted to the published current version", () => {
    expect(migration).toContain("current published lesson revisions are readable");
    expect(migration).toContain("l.source_version=lesson_revisions.version");
    expect(actions).toContain("transition_learning_content_review");
    expect(page).toContain("Synthetic test workflow");
    expect(page).toContain("revision_requested");
    expect(page).toContain("Decision history");
  });

  it("limits synthetic review visibility and direct workflow mutation", () => {
    expect(migration).toContain("users read their own academic workflow role");
    expect(migration).toContain("r.scope = 'synthetic_reviewer' and assigned_reviewer = r.user_id");
    expect(migration).toContain("Lesson review events must match a workflow transition");
    expect(migration).toContain("Create a new immutable revision before resubmission");
    expect(migration).toContain("Verified lesson source provenance is required");
  });
});
