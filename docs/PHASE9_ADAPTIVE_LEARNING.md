# Phase 9 Adaptive Learning and Analytics

## Status

Foundation implementation is on `development`. Phase 9 is local and proposed for database review. The migration is not executed remotely and AI remains disabled.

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

## Proposed Migration

`supabase/migrations/202612040001_phase9_adaptive_learning.sql`

The migration is proposed for review and is not applied locally or remotely. It includes rollback-only assertions in `tests/integration/phase9-postgres.sql`.

## Validation Evidence

- Full unit suite: 119 tests passed across 14 files.
- Focused Phase 9/assessment suite: 51 tests passed across five files.
- TypeScript typecheck: passed.
- ESLint: passed.
- Production build: passed; `/analytics` is included as a dynamic route.
- Dependency audit: zero vulnerabilities.
- Phase 8 Playwright regression: 6 passed, 0 failed.
- `git diff --check`: passed.
- Credential-pattern scan: no credentials or secret payloads found in source, migration, tests, or documentation.

The Phase 9 migration and rollback script were not executed. No remote migration or database push was run.

## Remaining Blockers

- Phase 8 is preserved in the worktree but is not committed on `development`; final commit boundaries were not changed.
- Phase 9 database tables, RPCs, RLS policies, and generated learning events require migration review and authorized Testing execution.
- The dashboard currently uses owner-filtered existing Phase 8 objective and subject summaries. It will populate stronger subject and historical views once the proposed learning-event materialization is wired and executed.
- Live AI remains disabled. Smart Review reuses existing source-grounded question data but does not automatically generate questions or consume quotas.
- Verified PRC competency analytics remain unavailable until competency mappings and source verification exist.
