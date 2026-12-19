import assert from "node:assert/strict";
import { test } from "node:test";
import { attachAttributions, buildWorksheet, rehearseSyntheticDraftImport, validateDecision } from "./review-workflow.mjs";

test("offline worksheet maps exactly 60 original review inputs and six unapproved candidates", () => {
  const { rows, mapped } = buildWorksheet();
  assert.equal(rows.length, 66);
  assert.equal(mapped.length, 21);
  assert.equal(rows.filter((row) => row.origin === "EXISTING_FORMATIVE_SAMPLE").length, 60);
  assert.equal(rows.filter((row) => row.origin === "NEW_UNAPPROVED_CANDIDATE").length, 6);
  assert.equal(new Set(rows.map((row) => row.item_id)).size, 66);
  assert.ok(rows.every((row) => row.question && row.draft_answer_or_rubric && row.draft_rationale_or_feedback
    && row.competency && row.source_pinpoints && row.content_sha256.length === 64 && row.review_bundle_sha256.length === 64));
  assert.ok(rows.every((row) => !row.reviewer_id && !row.reviewer_decision && row.author_id === "UNVERIFIED"));
  assert.equal(mapped.filter((row) => row.mapping_status === "PINPOINT_REVISION_REQUIRED").length, 1);
});

test("decisions bind to the exact item and reject self-approval or unknown authorship", () => {
  const [item] = buildWorksheet().rows;
  const base = { item_id: item.item_id, reviewed_sha256: item.content_sha256, reviewed_bundle_sha256: item.review_bundle_sha256, reviewer_id: "synthetic_reviewer",
    decided_at: "2026-12-19T00:00:00Z", note: "Synthetic editorial decision", reviewer_qualification_evidence: "synthetic fixture",
    source_review_evidence: "synthetic fixture", curriculum_resolution_ref: "synthetic fixture" };
  assert.equal(validateDecision(item, { ...base, decision: "REQUEST_REVISION" }).workflow_status, "REQUEST_REVISION");
  assert.equal(validateDecision(item, { ...base, decision: "REJECT" }).workflow_status, "REJECT");
  assert.throws(() => validateDecision(item, { ...base, decision: "APPROVE" }), /unverified author/);
  const attributed = { ...item, author_id: "synthetic_author" };
  assert.throws(() => validateDecision(attributed, { ...base, decision: "APPROVE", reviewed_sha256: "0".repeat(64) }), /exact item version/);
  assert.throws(() => validateDecision(attributed, { ...base, decision: "APPROVE", reviewed_bundle_sha256: "0".repeat(64) }), /exact review bundle/);
  assert.throws(() => validateDecision(attributed, { ...base, decision: "APPROVE", reviewer_id: "synthetic_author" }), /Author cannot approve/);
  assert.throws(() => validateDecision({ ...attributed, source_status: "SOURCE_HOLD" }, { ...base, decision: "APPROVE" }), /source issue/);
  assert.throws(() => validateDecision(attributed, { ...base, decision: "APPROVE", curriculum_resolution_ref: "" }), /Curriculum discrepancy/);
  assert.equal(validateDecision(attributed, { ...base, decision: "APPROVE" }).workflow_status, "OFFLINE_APPROVAL_RECOMMENDATION_ONLY");
});

test("author attribution requires evidence tied to the reviewed version", () => {
  const item = buildWorksheet().rows[0];
  assert.throws(() => attachAttributions([item], [{ item_id: item.item_id, author_id: "synthetic_author",
    content_sha256: "0".repeat(64), review_bundle_sha256: item.review_bundle_sha256, evidence_ref: "synthetic fixture" }]), /Stale attribution/);
  const attributed = attachAttributions([item], [{ item_id: item.item_id, author_id: "synthetic_author",
    content_sha256: item.content_sha256, review_bundle_sha256: item.review_bundle_sha256, evidence_ref: "synthetic fixture" }]);
  assert.equal(attributed[0].author_id, "synthetic_author");
});

test("synthetic import rehearsal stops at draft visibility boundary", () => {
  assert.deepEqual(rehearseSyntheticDraftImport(), {
    synthetic_item: 1, decisions_exercised: 3, negative_decisions_rejected: 3,
    simulated_import_state: "DRAFT", learner_visible: false, database_operations: 0,
  });
});
