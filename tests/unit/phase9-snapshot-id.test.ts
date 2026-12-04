import { describe, expect, it } from "vitest";
import { createPhase9SnapshotId } from "../../src/lib/analytics/snapshot-id";

describe("Phase 9 mastery snapshot identity", () => {
  it("uses a stable, distinct UUID for each owner, attempt, and subject", () => {
    const snapshotId = createPhase9SnapshotId("owner-a", "attempt-a", "subject:law");

    expect(snapshotId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(createPhase9SnapshotId("owner-a", "attempt-a", "subject:law")).toBe(snapshotId);
    expect(createPhase9SnapshotId("owner-a", "attempt-b", "subject:law")).not.toBe(snapshotId);
    expect(createPhase9SnapshotId("owner-a", "attempt-a", "subject:other")).not.toBe(snapshotId);
  });
});
