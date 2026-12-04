# Phase 11 — Phase 8 Function Reconciliation

## Status

**Local synchronization complete; Testing application independently reported.** The project owner supplied a temporary read-only reference containing the three Testing function definitions and verified normalized body checksums. The reference file remains an untracked temporary input and is not included in this record.

The approved incremental SQL is now in the official local migration sequence at `supabase/migrations/202612040005_phase8_function_reconciliation.sql`, mapped to Testing migration `20261203181041 — phase8_function_reconciliation`. The owner reports it was applied and verified on Testing. This worktree did not execute it, reapply any migration, or change the remote schema.

## Reconciled behavior

### `normalize_assessment_text`

The local function now follows the deployed operation order: coalesce SQL `NULL` to empty text, apply Unicode NFKC, collapse whitespace runs to one ASCII space, trim the collapsed result, then lowercase. This matters for leading/trailing whitespace and compatibility characters; trimming before normalization would not preserve the deployed order. The rollback-only SQL assertions cover mixed whitespace, NFKC compatibility characters, decomposed accents, and null/empty/whitespace-only input.

### `save_assessment_response`

The local reconciliation migration preserves these deployed behaviors and stricter local checks:

- Keep the service-role guard, owner-scoped attempt lock, open-attempt check, exam deadline validation, and attempt-question ownership check.
- Convert JSON `null` to SQL `NULL`; accept only strings or arrays, and only permit arrays for multiple-response questions.
- Retain the stricter local multiple-response bounds: at most eight entries, all strings, each item 1–500 characters, and reject normalized whitespace-only entries (including tabs, newlines, and Unicode spaces) via `normalize_assessment_text`.
- Preserve empty-array clearing: an empty array remains valid, is saved, and removes any prior objective score.
- For Learning Mode objective questions, load and validate the protected answer key and calculate the score **before** inserting/updating the response. A missing key therefore cannot persist the requested response.
- Persist a valid blank/empty response, remove any previous objective-score row, and return a generic saved result with no feedback. This prevents stale correctness, stale feedback, and answer-key disclosure for unanswered questions.
- For answered objectives, upsert the score and return feedback as before.

The merged `save_assessment_response` body intentionally differs from the deployed checksum only by retaining the stricter multiple-response input bounds. It preserves the deployed answer-key-before-write and unanswered-score-removal semantics.

### `save_assessment_essay_evaluation`

The reconciled body explicitly rejects SQL `NULL` rubric results and evaluator kinds, while retaining object-shape validation and the evaluator allowlist. It keeps the deployed attempt-level lock before locking the essay evaluation row. It validates the owner, essay type, and submitted/expired attempt state before completion; only pending or failed rows can be completed; later requests are idempotent. Summary refresh occurs after the evaluation update in the same transaction, while the parent attempt lock serializes concurrent evaluations for different essays in that attempt.

The Phase 8 E2E suite passed **6/6** against the authorized Testing project using synthetic fixtures and deterministic evaluation. Its concurrency case sent independent RPCs for two essay questions plus a conflicting duplicate, checked pending and completed overall/subject summaries, rejected a cross-owner request, and verified a later conflicting retry did not overwrite the result. The suite teardown completed, and a read-only check found no `phase8-e2e-*` subjects, materials, or review sessions remaining.

## Files and validation boundary

- Baseline definitions: `supabase/migrations/202612030003_phase8_assessment_engine.sql`
- Incremental synchronization migration: `supabase/migrations/202612040005_phase8_function_reconciliation.sql`
- Rollback-only normalization checks: `tests/integration/phase8-postgres.sql`
- Gated application behavior and concurrency checks: `tests/integration/e2e/assessment.spec.ts`
- Local source-contract regressions: `tests/unit/database-security.test.ts`

The owner-reported remote function checksums and migration application are historical supplied evidence; no SQL assertion script or migration was executed in this run. The browser run verified the deployed application behavior for blank/cleared responses, whitespace validation, answer-key protection, SQL NULL evaluation guards, independent concurrent essay evaluations, idempotency, owner isolation, and summary consistency. Do not reapply the mapped Testing migration or repair migration history. Fresh database installation must use the local migration order documented in the [Phase 11 deployment readiness report](./PHASE11_DEPLOYMENT_READINESS.md).
