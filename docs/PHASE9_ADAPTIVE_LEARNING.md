# Phase 9 Adaptive Learning and Analytics

## Status

Phase 9 application integration is present on `development`; AI remains disabled. The Testing database rollback checks were independently executed and supplied by the user, and the independent-RPC stress scenarios passed in this worktree. No migration was reapplied. Existing synthetic records without traceable provenance were preserved.

## Architecture

Phase 9 reuses submitted Phase 8 assessment attempts, attempt questions, objective scores, and subject summaries. It adds owner-isolated tables for learning events, mastery snapshots, difficulty preferences, spaced-repetition items, smart-review recommendations, study plans, and daily plan adjustments.

- Learning events deduplicate by owner plus question; repeated exposure does not create duplicate mastery evidence.
- Mastery snapshots exclude essay evaluations and pending/mock essay scores.
- Official PRC subject IDs are linked only when verified blueprint data exists.
- No competency-level analytics are generated without verified competency mappings.
- Difficulty preferences are user-configurable and never alter PRC blueprint weights.
- Smart review recommendations are deterministic and do not call an AI provider or consume quotas.

## Mastery Formula

Insufficient evidence is returned until at least five objective attempts exist.

```text
score = 100 * (
  0.55 * overall_accuracy
  + 0.25 * recent_accuracy
  + 0.10 * evidence_factor
  + difficulty_bonus
  + review_bonus
  - repeated_mistake_penalty
  - decline_penalty
)
```

- `overall_accuracy`: correct objective answers / answered objective questions.
- `recent_accuracy`: correctness over the latest ten objective exposures.
- `evidence_factor`: `min(attempted_count / 20, 1)`.
- `difficulty_bonus`: `(average_difficulty - 1) * 0.05`; difficulty ranks easy=1, intermediate=2, hard=3.
- `review_bonus`: `min(0.08, review_count * 0.02)`.
- `repeated_mistake_penalty`: `min(0.18, repeated_mistakes * 0.04)`.
- `decline_penalty`: `0.08` when recent performance is declining.

Thresholds:

- Insufficient evidence: fewer than five objective attempts.
- Low: score below 50.
- Developing: score 50 through 74.
- Proficient: score 75 or higher.

This formula is explainable but not a psychometric estimate. One incorrect answer does not create weak mastery. Mock/provider essay scores are excluded.

## Weak Areas and Difficulty

Weak-area detection requires five objective answers. Accuracy below 50% with declining or low recent performance is weak; 50-74% or recent decline is developing. Insufficient data remains distinct from low mastery.

Difficulty remains intermediate until five sustained attempts exist. Sustained accuracy of at least 80% recommends hard; below 50% recommends easy; otherwise intermediate. A student override takes precedence. Official subject weights remain unchanged.

## Spaced Repetition

Initial intervals are 1, 3, 7, 14, and 30 days. The intervals are configurable application defaults, not scientifically optimized schedules.

- `again`: reset to the 1-day interval.
- `hard`: step back one interval.
- `good`: advance or retain the current interval.

All timestamps are stored in PostgreSQL timestamptz and due-state calculations use UTC instants. UI timezone configuration is retained per owner.

## Study Planning

Plans support target examination date, 10-240 daily minutes, preferred weekdays, priority subjects, review length, and timezone. Generated plans cap workload, rotate priority subjects, prioritize overdue work, and omit unscheduled weekdays. Missed study days remain skippable and are not penalized.

## Smart Review

Priority starts with weak subjects, repeated misses, overdue items, uncovered material, and recommended difficulty. The score is explainable and capped at 100. Smart Review does not generate questions automatically or invoke external AI.

## Scoring Compatibility

Historical assessment scores are preserved. Objective accuracy remains separate from the existing 1-point objective / 100-point essay schema. Pending and mock essay evaluations are excluded from factual mastery. Configurable normalized section weighting remains pending and is not implemented.

## Migration Mapping and Database Verification

Both migrations are reported as applied to the isolated CrimPrep-AI-Testing project:

- Local original: `supabase/migrations/202612040001_phase9_adaptive_learning.sql`
- Remote original: `20261203101720 — phase9_adaptive_learning`
- Local incremental: `supabase/migrations/202612040002_phase9_incremental_completion.sql`
- Remote incremental: `20261203114423`

The user reports that the repository's `tests/integration/phase9_incremental-postgres.sql` was executed in a rollback-only transaction against Testing: **18/18 checks passed**, in addition to the prior **29/29 behavioral checks**. The user also reports **42/42 public tables with RLS**, rollback confirmed, and existing database records preserved. These database results were not rerun in this worktree; no SQL Editor interaction or migration execution occurred here.

The local original migration remains 445 lines and matches the supplied SHA-256 `C1154648A56FD88DE43F0AA3654BC3577A5AB07316E71261D57441DCB3A62F4C`. No migration was reapplied or pushed during this work.

## Validation Evidence

Results observed in this worktree:

- Full project validation: **124/124 unit tests across 14 files**; lint, typecheck, production build, and the configured public landing-page HTTP probe passed.
- `npm audit`: **0 vulnerabilities**.
- Phase 8 Playwright: **6/6 passed**, including the answered-only event-materialization regression.
- Phase 9 Playwright: **6/6 passed** in the completed suite.
- Phase 11 targeted rerun: Phase 8 **6/6 passed in 2.6 minutes** and Phase 9 **6/6 passed in 1.8 minutes** against the authorized Testing project. Deterministic mock generation/evaluation was used; no external provider was called.
- Phase 7/7.5/9 success-config run: **16 passed, 8 skipped**. The gated Phase 8 and failure/timeout cases were run separately and passed: Phase 8 **6/6**, failure **1/1**, timeout **1/1**.
- Final independent-RPC stress run: **4/4 selected tests passed**. Eight separate RPC clients concurrently materialized the same finalized answer (one insert, seven deduplications); eight cycle authorizations returned the same server-issued key; six Smart Review refreshes completed; eight same-cycle completions produced one effective update and seven idempotent results; a conflicting outcome was rejected; and two concurrent study-day reschedules returned controlled collision errors without changing the existing schedule.
- `git diff --check`: passed.

All browser tests used the configured CrimPrep-AI-Testing project with `AI_ENABLED=false` and deterministic mock generation. Test cleanup removed only records created by the run and restored the original quota.

The Phase 9 rerun temporarily raised the quota because the read-only preflight showed the original limits were insufficient for the synthetic generation fixture. The suite teardown restored them, and a read-only post-run check verified `app_limit=20`, `user_limit=5`, `window_minutes=60`, and `reservation_timeout_minutes=10`. It also found zero rows for the designated owner in all seven Phase 9 learning tables and zero `phase9-e2e-*` subjects, materials, and review sessions. A separate post-run check found zero `phase8-e2e-*` subjects, materials, and review sessions. No existing records were deleted.

## Existing Synthetic-Record Audit

A read-only audit after the stress run found:

- The designated Phase 9 owner (Owner B) had **zero rows** in all seven Phase 9 tables after cleanup.
- Owner A retained **49 mastery snapshots**, **2 spaced-repetition items**, and **1 difficulty preference**. The snapshots include subject keys tagged with two prior `phase8-e2e` runs, alongside overall, unassigned, and other subject snapshots. There are no learning-event rows for this owner.
- Both repetition items have a null source-question reference, so their original question/session cannot be proven from current relational data. Their creation times align with the earlier synthetic Phase 8 run window, but that is not conclusive provenance.
- These Owner A records were present before this stress run and were **not deleted or modified**.
- The Testing quota was restored to `app_limit=20`, `user_limit=5`, `window_minutes=60`, and `reservation_timeout_minutes=10`.

## Application Status and Remaining Blockers

The Phase 9 browser suite exercises finalized assessment materialization, mastery and historical charts, difficulty overrides, Smart Review, repetition completion, and study-plan priorities, collisions, completion, and rescheduling. Mixed objective/essay score normalization remains a proposed improvement; current historical grading rules are unchanged. PRC competency analytics remain unavailable without verified competency mappings.

The independent concurrency checks and application regressions passed. The rollback-only SQL outcome and prior database assertions are user-reported independent results, not local reruns. This worktree is on `development`; pending changes are limited to Phase 9 application, migration, test, and documentation files plus the Phase 8 regression test. No environment/credential files or generated artifacts are included in the pending path list. No files were staged, and no commit, push, merge, or deployment was performed.

Live AI remains disabled. No external provider calls are part of this implementation. Verified PRC competency analytics remain unavailable until source-backed competency mappings exist.
