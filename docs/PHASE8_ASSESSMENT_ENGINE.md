# Phase 8 Interactive Assessment Engine

## Scope and Status

Phase 8 adds Learning Mode and Exam Mode for ready Custom Review and PRC TOS question sets. Attempts snapshot their question payloads and protected answer keys so subsequent source cleanup cannot alter in-progress or completed assessment behavior.

The corrected migration is recorded in the isolated **CrimPrep-AI-Testing** project as `20261203044002 — phase8_assessment_engine_corrected`. Its local counterpart is `supabase/migrations/202612030003_phase8_assessment_engine.sql`; the remote and local version strings differ and must not be treated as an instruction to reapply or push the migration.

The Phase 11 function reconciliation is recorded remotely as `20261203181041 — phase8_function_reconciliation`; its local counterpart is `supabase/migrations/202612040005_phase8_function_reconciliation.sql`. The owner reports the remote application and function verification. The local migration was added to the official sequence but was not executed in this worktree.

- Rollback-only SQL assertions: `tests/integration/phase8-postgres.sql`
- Gated database/browser tests: `tests/integration/e2e/assessment.spec.ts`
- The remote assertion and RLS results below were reported by the project owner. They were not rerun as part of this local validation.

This run made no remote schema changes, migration reapplication, automated `db push`, production changes, or external AI-provider calls.

## Data Model

- `assessment_modes`: Learning/Exam behavior flags.
- `assessment_attempts`: owner, review session, mode, lifecycle state, submission reason and timestamps.
- `assessment_attempt_questions`: ordered public question snapshots and subject metadata.
- `assessment_attempt_answer_keys`: per-attempt protected key/rubric snapshots; no authenticated read policy or grant.
- `assessment_responses`: learner response, save timestamp, and review flag.
- `assessment_timers`: server start, duration, and deadline for Exam attempts.
- `assessment_objective_scores`: deterministic result and authorized answer explanation.
- `assessment_essay_evaluations`: pending/completed/failed/unanswered evaluation and rubric result.
- `assessment_summaries` and `assessment_subject_summaries`: separate objective/essay totals and TOS/custom subject breakdown.
- `mistake_review_history`: owner-scoped records of submitted incorrect responses queued for review.

All assessment tables have RLS. Authenticated users receive read-only grants and owner policies. Mutations use service-role-only security-definer RPCs after each Server Action independently authenticates the user and verifies ownership. Row locks enforce one-way submission and concurrent idempotency. Exam scores are not readable until terminal submission; Learning feedback is readable only after the current objective answer is saved. Answer keys remain protected in both modes.

## Scoring and Timer Policy

Objective answers use Unicode NFKC normalization, case folding, whitespace trimming/collapse, and exact matching. Identification supports explicitly stored accepted alternatives. Multiple-response answers require an exact set match; extra or missing choices score incorrect. Unanswered questions are tracked separately and receive zero earned points without being counted as incorrect.

Exam deadlines are created from PostgreSQL `clock_timestamp()` and stored server-side. The client countdown is display-only. Save and submit RPCs recheck the deadline while holding an attempt row lock. Manual submit and deadline expiry transition an attempt once; post-submit edits are rejected.

Pending and failed essay evaluations keep the overall score pending rather than treating an essay as zero. Submitted unanswered essays are counted as unanswered. Objective and essay totals remain separately visible.

### Mixed-assessment weighting

The current schema assigns 1 point to each objective question and 100 points to each essay. For a test with 3 objective questions and 2 essays, the maximum is 203 points: the objective section contributes 1.48% of the total, while the essay section contributes 98.52%. One essay is worth 100 times one objective question, so the aggregate score is effectively an essay score; this weighting should be explicit to learners and reviewers.

Do not silently change these grading rules. A balanced policy to consider for a future, explicitly approved grading change is to normalize objective and essay section scores independently, then weight each section 50/50. Keep the overall result pending until all submitted essay evaluations are complete; the objective subtotal may be shown separately in the meantime.

## Essay Evaluation Boundary

`EssayEvaluator` is provider-independent. The deterministic evaluator is enabled only by the existing non-production, exact-project Playwright mock gate; it measures expected-phrase coverage for test behavior and explicitly does not assess factual accuracy. It makes no provider request. Normal configuration keeps `AI_ENABLED=false`, and essay evaluations remain pending until an approved evaluator is configured. Any future provider-backed evaluator must use the existing server-only provider restrictions and quota/accounting safeguards.

All feedback must be labeled educational practice feedback, not official PRC grading. Detailed PRC competencies remain pending official document verification and are not fabricated.

## Validation

Local checks that do not require a Phase 8 database migration:

```powershell
npx vitest run tests/unit/assessment-scoring.test.ts tests/unit/essay-evaluation.test.ts tests/unit/database-security.test.ts
npm run typecheck
npm run lint
npm run build
npm run test:e2e:phase7
```

The Phase 8 E2E suite requires `PHASE8_E2E_ENABLED=true`, the existing exact-ref Testing credentials, and `AI_ENABLED=false`; it fails closed when prerequisites or the Phase 8 schema are missing. If fixture IDs are not supplied, the suite creates owner-owned Custom Review and PRC TOS fixtures through the authenticated Review Studio and deterministic mock pipeline using synthetic study materials. It verifies ownership, readiness, question mix, and protected-key snapshot behavior before testing. The expiry case changes only its synthetic timer row. Cleanup is scoped to run-tagged synthetic subjects, materials, review sessions, jobs, and attempts created after the pre-run attempt snapshot; pre-existing attempts are preserved.

Run `tests/integration/phase8-postgres.sql` only after review and manual application to a disposable isolated test database. It creates a temporary assertion table, performs no durable fixtures, and ends with `ROLLBACK`. It was not re-run during this blocker-resolution pass and no migration was applied; the Playwright suite used the authenticated UI, owner-scoped Supabase access, and existing RPCs.

## Validation Results

The final Phase 8 Playwright run executed on `development` against **CrimPrep-AI-Testing**, with `AI_ENABLED=false` and the existing deterministic mock gate:

```powershell
$env:PHASE8_E2E_ENABLED = 'true'
$env:AI_ENABLED = 'false'
npm run test:e2e:phase7 -- tests/integration/e2e/assessment.spec.ts
```

Result: **6 passed, 0 failed** (3.8 minutes). The run covered:

- Learning feedback, autosaving, cleared-response score behavior, and attempt resumption.
- Exam answer-key protection before submission, final scoring, mistake review, and concurrent idempotent submissions.
- Server-enforced exam expiration.
- Pending essays excluded from scoring, deterministic evaluation, and concurrent essay-evaluation summary refresh.
- Owner RLS isolation from the second account.
- PRC TOS result breakdown by official subject.

The Learning Mode case also exercised whitespace normalization, JSON `null`, cleared/blank responses, and invalid objective/multiple-response arrays. Synthetic Custom Review and PRC TOS fixtures were created through the authenticated Review Studio using synthetic educational text and the deterministic mock pipeline. Test cleanup completed successfully and was constrained to this run's generated fixtures and attempts; no pre-existing attempts were selected for deletion. No external provider call was made.

Earlier validation recorded before this final integration run: `npm test` passed 104 tests across 13 files; lint, typecheck, production build, and `npm audit` passed (zero vulnerabilities). Those standalone checks were not repeated during this blocker-resolution run. Earlier Phase 7/7.5 Playwright evidence was 10 passed and 8 skipped. The project owner reports 13/13 supplied SQL assertions, 14/14 additional behavioral checks, 34/34 public-table RLS checks, protected-key checks, cleanup checks, and preservation of original AI quota limits; these database assertions were not rerun in this run.

### Remote migration comparison

The Testing project records the applied migration as `20261203044002 — phase8_assessment_engine_corrected`; the local migration is `supabase/migrations/202612030003_phase8_assessment_engine.sql`. These version strings are a mapping, not an instruction to reapply or push a migration.

An earlier independent check reported that all nine remote Phase 8 assessment function body checksums matched the previously supplied corrected migration. That check was not proof that the current local migration had full body parity. A later Phase 11 comparison reports three local Phase 8 function-body differences; see the reconciliation addendum below and the [Phase 8 reconciliation proposal](./PHASE11_PHASE8_RECONCILIATION_PROPOSAL.md).

The local migration retains additional validation improvements that are not a requirement to discard:

- JSON `null` is normalized to SQL `NULL`.
- Invalid response shapes and array misuse are rejected.
- Multiple-response arrays reject normalized whitespace-only items (including Unicode whitespace), overlong items, and arrays longer than eight choices; empty arrays remain valid for clearing an answer.
- Cleared objective responses remove the prior score row rather than retaining stale correctness.
- Unanswered Learning Mode responses return a generic saved result without feedback.

These local checks improve invalid-input handling. No migration was reapplied, no `db push` was run, and no production project was accessed.

### Phase 11 local-to-remote reconciliation update

The supplied comparison reports that all 32 application functions exist remotely, 25/32 function bodies match the current local migration set, and seven differ. The temporary read-only reference subsequently supplied the deployed definitions for the three differing Phase 8 functions and owner-reported normalized checksums matching Testing.

The local implementation now follows the deployed normalization order: coalesce null, apply NFKC, collapse whitespace, trim, then lowercase. Response saving converts JSON `null` to SQL `NULL`, retains stricter array item/count/length validation, checks the answer key before persistence, and locks the owner-scoped attempt while enforcing state and deadline. Cleared/unanswered responses remove prior objective scores and return no feedback. Essay evaluation explicitly rejects SQL `NULL` rubric results and evaluator kinds, locks the parent attempt before the evaluation row, validates owner/status, is idempotent, and refreshes summaries within the same transaction.

The local baseline migration and the official incremental migration preserve stricter multiple-response limits, normalized whitespace rejection, and explicit SQL NULL evaluation guards. The owner reports the incremental migration was applied and verified on Testing. No migration was executed or reapplied during this run.

Mixed-assessment weighting remains the existing 1-point objective / 100-point essay schema and is not silently changed. Configurable section weights with a clearly approved normalized objective/essay policy is recorded as a pending improvement.

### Readiness

**Current integration verdict: PASS** — all six gated Phase 8 browser cases passed against Testing with AI disabled. The run covered two independent essay evaluations plus a conflicting duplicate, pending and completed overall/subject summary consistency, cross-owner rejection, and idempotent retry behavior. Run-tagged synthetic fixtures were verified absent after cleanup.

**SQL validation boundary:** repository SQL assertion scripts and migrations were not executed in this run. Testing application of migration `20261203181041` and matching function definitions are owner-reported, not independently re-queried here. Mixed-assessment point weights remain unchanged: 1 point per objective and 100 per essay. Configurable section weighting remains a proposed future improvement, not an implemented grading change.