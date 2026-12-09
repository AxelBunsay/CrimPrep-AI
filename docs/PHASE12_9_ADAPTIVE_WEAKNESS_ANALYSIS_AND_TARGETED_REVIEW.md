# Phase 12.9 ? Adaptive Weakness Analysis and Targeted Review

Verification date: 7 December 2026 (Asia/Manila). Development checkpoint report.

## Baseline and scope

- Branch: `development`; entry commit `e88b7329a1112e716656801311245ad49a4de1d8` (`feat(phase-12.8): implement question quality assurance and secure academic review workflow`). The working tree was clean at preflight.
- All 46 baseline migration versions matched instance A before changes. Repository rules, the roadmap, Phase 12.8 evidence, existing assessment/mastery/repetition/planning code, and installed Next.js server-component guidance were reviewed.
- Effective targets: application `http://127.0.0.1:3000`, Supabase API `http://127.0.0.1:56001`, PostgreSQL `127.0.0.1:56002`. CLI output explicitly identified custom Postgres on this loopback target. No remote project was accessed.
- Existing assessment, protected answer-key, grading, curriculum, mistake-retry, flashcard, Smart Notes, and rating workflows are reused. No external generation provider or paid service is enabled.

## Implemented functionality

`/adaptive` adds subject/competency priorities, expandable coverage/Bloom/lesson evidence, explanations, recent comparable improvement, due flashcard links, curriculum lesson/practice links, private-note suggestions, and daily/weekly plans. New learners receive exploratory resources and an explicit no-evidence state. Unavailable evidence fails closed without invented zeros.

The existing analytics page links Smart Review to this workspace and uses the same canonical model for current practice classification. Historical charts remain available and are labeled as recorded-answer counts that can include repeats. Historical answer accuracy now filters out unfinished attempts. The legacy materializer retains stable, append-only snapshot IDs, derives new summaries from the canonical model, and preserves existing repetition due dates on repeated materialization. Previous mastery and weighted-rating snapshots are not rewritten. Failure to load adaptive evidence returns a controlled materialization error, allowing the existing submission/results and rating flow to continue.

## Evidence architecture

A service-only, security-invoker `read_adaptive_bundle(owner)` SQL function reads one consistent database snapshot. Server actions derive the owner from authenticated session identity; the browser cannot choose it. RLS and restricted grants remain active.

| Source | Treatment |
|---|---|
| Finalized Learning Mode, regular and completed mock assessments | Protected, scored objective snapshots; only submitted/expired attempts with a submission timestamp |
| Curriculum knowledge checks | Existing curriculum practice attempts, with lesson/revision and competency/Bloom identifiers |
| Mistake retries | Existing protected retry workflow; content identity survives replacement generated-question UUIDs |
| Unanswered questions | Separate count; neither incorrect nor part of objective accuracy |
| Pending/failed essay evaluation | Pending, excluded from objective accuracy |
| Other essay/ungraded evidence | Ungraded, excluded from objective accuracy |
| Flashcard history and lesson completion | Owner-private self-reports, shown separately; no objective mastery credit |
| Plan completion | Self-reported activity only; never changes objective proficiency |
| Manual rating simulations | Never queried as learning evidence |
| Unfinished attempts | Excluded, including saved Learning Mode feedback |
| Synthetic/provider-mock records | Excluded from actual mastery; explicitly registered test owners have a visibly labeled software-validation workspace |

The event key is the immutable attempt-question snapshot ID. Timestamps, attempt IDs, question revision IDs, source/mode, subject, coverage, competency, Bloom and lesson mappings remain available. Normalized content identity uses the existing Phase 12.8 normalization function over question type, stem and options. Duplicated event IDs are ignored; repeated identities update observations without increasing independent coverage. Historical source records are not changed.

The read endpoint refuses a partial report if the owner's attempt-question inventory exceeds 10,000. It does not silently truncate evidence. Large-account performance beyond this guard is an outstanding scaling requirement.

## Canonical practice model: `adaptive-v1`

These are application heuristics, not calibrated mastery estimates, official PRC grades or validated academic coefficients.

1. Keep valid finalized objective evidence in a trailing 90-day window; reject future timestamps. The recent window is 30 days.
2. Group answered evidence by normalized question identity within each target. Use the latest correct/incorrect observation per identity for accuracy. Pending, unanswered and ungraded records do not overwrite an objective observation.
3. Accuracy is latest correct identities / distinct answered identities. With no denominator it is unknown, never zero.
4. A recurring mistake is an identity answered incorrectly in at least two distinct finalized attempts within the window.
5. Comparable change is the mean of latest-correct minus first-correct for at least three matched identities whose first and last observations belong to different attempts. This is an association, not evidence that targeted review caused the change.
6. Delayed repeat accuracy requires at least three identities observed at least seven days apart. It measures repeated-item performance, not general retention.

| Classification | Minimum conditions |
|---|---|
| Unassessed coverage | No relevant evidence in the window |
| Insufficient evidence | Relevant evidence exists, but fewer than 3 answered identities, fewer than 2 finalized answered attempts, or fewer than 3 recent identities |
| Demonstrated weakness | Sufficient evidence and recent identity accuracy below 60% |
| Demonstrated improvement | Sufficient evidence, accuracy at least 60%, at least 3 matched identities and improvement at least 20 percentage points |
| Established practice proficiency | Sufficient evidence, recent accuracy at least 85%, at least 8 identities, 3 UTC study dates and observations spanning at least 7 days; improvement classification takes precedence when applicable |
| Developing competency | Sufficient evidence without the preceding conditions |

Confidence is described as limited evidence or broader practice evidence. Broader evidence requires 8 identities, 3 study dates and a 7-day span. Repeated retries cannot manufacture the distinct-question requirement. Confidence is not a statistical interval or success probability. Sparse but correct evidence remains insufficient for a proficiency classification.

## Explainable priority calculation

The code-owned weights are validated to be nonnegative and total 100; `analyzeTarget` accepts an explicit weight configuration. Defaults live in the versioned model definition. Students cannot submit alternative mastery weights or fabricated evidence. Changes to deployed coefficients require a reviewed model-version change.

For each target, let `U` be distinct answered identities, `A30` recent identity accuracy, `R` recurring mistake identities, `D` days since the latest objective answer and `W` the active rating-policy subject weight:

| Component | Normalized value | Weight |
|---|---|---:|
| Recent error | `1 - A30`, available only with at least 3 recent identities | 35 |
| Recurring mistakes | `R / U`, available only with at least 3 identities | 25 |
| Review overdue | `clamp((D - 7) / 21, 0, 1)`; unknown without an objective answer | 20 |
| Subject importance | `clamp(W / 20, 0, 1)` | 15 |
| Coverage gap | `1 - clamp(U / 8, 0, 1)` | 5 |

Each contribution is rounded to two decimals; the priority is the rounded sum. Missing performance components contribute no invented error and weights are not redistributed. The overdue component is an explicit seven-day objective-review cadence heuristic; actual flashcard due dates are handled independently in resource recommendations. Importance or coverage gaps alone cannot establish weakness. Overall/Bloom targets have no inferred subject weight.

Ranking puts sufficient observed evidence before exploratory coverage, then sorts descending score, target kind and stable identifier. Explanations expose every contribution, missing component, sample count, recurrence and confidence limit. Recommended curriculum resources prioritize observed targets, then exploratory coverage; due decks and unresolved mistake practice are included separately. Their scheduling order is not another mastery score. Existing mappings, including suggested/application-defined relationships, are not represented as new academic verification.

## Review planning and feedback

- Reuses `study_plans` preferences; additive item/state/history tables provide resource-level activities. Existing `study_plan_days` and historical plans remain intact and accessible in analytics.
- Seven local calendar dates, configured IANA time zone, selected weekdays, 10?240 available minutes/day and 5?60 minutes/activity.
- Reserves five-minute breaks between activities, respects the daily budget, limits each resource to at most twice per generated week, and avoids same-resource duplicates on one day. Completed/postponed reservations count toward capacity and repetition limits.
- Completion, skipping, postponement/date or duration changes and regeneration are supported. Future completion is rejected. Past unfinished activities remain actionable without a missed-day penalty.
- Regeneration replaces pending items in the current seven-day window while preserving completed and postponed activities. Their recorded recommendation reasons remain historical; current recommendations are recalculated on return. Changes outside the regenerated window remain preserved.
- An owner advisory lock, row lock and expected revision protect plan mutations; a stale request is rejected. Successful mutations and their versioned details are recorded atomically in immutable history.
- New finalized performance refreshes recommendations automatically. The user explicitly regenerates scheduled activities so recalculation cannot silently overwrite chosen dates or completed work.
- Reading and self-rated review activity do not raise objective accuracy. Private notes never become shared question-bank content.

## Controlled before/after demonstration

The authenticated scenario uses an explicitly registered synthetic owner and private software-only questions mapped to an existing 20%-weighted subject. No shared question is approved or published.

| Observation | Before targeted retries | After targeted retries |
|---|---:|---:|
| Distinct answered identities | 3 | 3 |
| Finalized answered attempts | 2 | 5 |
| Latest recent accuracy | 0% | 100% |
| Unanswered records, excluded | 2 | 2 |
| Historical recurring identities | 3 | 3 |
| Error contribution | 35 | 0 |
| Recurrence contribution | 25 | 25 |
| Overdue contribution | 0 | 0 |
| Importance contribution | 15 | 15 |
| Coverage contribution | 3.13 | 3.13 |
| Priority | **78.13** | **43.13** |
| Classification | Demonstrated weakness | Demonstrated improvement |
| Confidence | Limited | Limited |

The student follows the actual Adaptive Review ? mistake retry ? Learning Mode ? save correct response ? finalize ? Adaptive Review path for three distinct mistakes. Replacement generated UUIDs do not inflate distinct coverage. Current mistake recommendations disappear after resolution; preserved plan history remains available. Historical recurrence deliberately persists until it leaves the evidence window. The observed 100-point matched improvement is not a causal claim or academic validation.

The plan demonstration uses 30 minutes/day and 10-minute activities, with five-minute breaks. It completes a current-day activity, postpones another by eight days and changes it to 15 minutes, regenerates pending work, verifies the two user changes survive, and races two requests against one revision. Only one concurrent update succeeds. Review completion and flashcard self-ratings leave objective evidence unchanged.

## Migrations and security

Current official Supabase [changelog](https://supabase.com/changelog.md) and [RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security.md) were consulted before database changes. No package upgrade was required.

| Migration | Purpose |
|---|---|
| `202612100013_phase12_9_adaptive_review.sql` | Owner-scoped plan state/items/history, restricted synthetic-owner marker, consistent evidence RPC, atomic authorized planner RPC; narrow trusted read permissions for existing private resources |
| `202612100014_phase12_9_plan_validation_permission.sql` | Adds service-role SELECT on `subjects`, required by the existing security-invoker study-plan validation trigger |

The second migration corrected a genuine permission dependency found in authenticated planning acceptance. The applied first migration was not edited. The existing `ensure_rls` trigger, owner policies, protected answer keys and academic publication controls remain enabled. No existing role attribute was elevated. Authenticated/anonymous users cannot invoke either adaptive RPC or write adaptive state/items/history/markers directly. Service calls always use the authenticated owner established on the server.

The synthetic-owner table is a restricted evidence-classification marker, not an academic reviewer role. One existing reserved `@example.test` owner was classified at migration time; its account and prior records remain intact. Newly created acceptance owners are registered explicitly and removed after testing. No real reviewer is assigned.

## Verification results

The final selected verification runs completed as follows. Counts refer to the final runs, not accumulated development reruns.

| Verification | Passed | Failed | Skipped | Unexecuted in selected run |
|---|---:|---:|---:|---:|
| Full Vitest suite, 33 files | 251 | 0 | 0 | 0 |
| Phase 12.9 authenticated end-to-end scenario | 1 | 0 | 0 | 0 |
| Affected existing Learning Mode/assessment/Smart Notes/flashcard regression | 1 | 0 | 0 | 0 |
| Public Chromium auth/landing/responsive tests | 7 | 0 | 0 | 0 |
| Database security assertion script | 1 | 0 | 0 | 0 |

ESLint, explicit TypeScript validation, production build (31 generated pages), Git diff checks, exact migration synchronization and preservation checks passed. The previous 228 unit cases remain, with two materializer expectations adapted to the new canonical minimum-evidence contract. There are 22 new calculation/planning cases and one new fail-closed materializer case.

Executed commands: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`; authorized local Playwright config `playwright.phase12-9-local.config.ts`; the `zero published bank preserves` regression from `phase12-8-acceptance.spec.ts`; public `auth.spec.ts` and `landing.spec.ts` with one worker; and `tests/database/phase12-9-security.sql` with PostgreSQL `ON_ERROR_STOP` inside a rollback transaction. Test service credentials were supplied only through the process environment, never saved in test sources.

The authenticated scenario verifies new/empty students, insufficient evidence, finalized-only collection, recurrence, unanswered handling, competency/subject explanations, lesson/practice and due-deck navigation, self-report separation, plan generation/completion/postponement/regeneration, preserved capacity, conflicting revisions, denied cross-account reads/writes/RPCs, denied reviewer assignment, zero-bank rejection, three real retry submissions, exact priority improvement, repeated-identity confidence protection, duplicate prevention and unchanged historical score/question/rating rows. The affected existing regression verifies ordinary Learning Mode, Exam Mode/resume, manual private Smart Notes and flashcards with the bank still unavailable.

Preliminary development runs exposed the missing trigger permission corrected by migration 014, outdated legacy unit fixtures, browser fixture synchronization/selector issues, and a transient cleanup deadlock when a fixture action was still in flight. Those were corrected; the deadlocked synthetic-only deletion rolled back and its explicit account ID was subsequently removed. A workstation network suspension and slower UI responses required a fresh browser run and longer UI waits. No assertion was removed to conceal a product failure; the current-recommendation assertion is scoped separately from intentionally preserved historical plan items.

Unexecuted outside the selected local verification: the three real 60/120/180 mock-preset configurations (blocked by zero approved inventory), live AI/provider flows, remote Testing/production and unrelated historical end-to-end suites. These are not counted as passed or as automatically skipped tests.

### Final preservation and cleanup

All 48 repository migration versions match the local ledger exactly. Whole-row sorted JSON aggregate MD5 fingerprints match the entry baseline for all 13 protected tables:

| Table | Preserved rows | Matching fingerprint |
|---|---:|---|
| learning_lessons | 126 | `e6bf9fa4cc2434eb73f3ffce1d4f37e3` |
| lesson_knowledge_check_mappings | 608 | `fdc3f0b8a74fedc591634797418ab223` |
| question_quality_versions | 620 | `9c030e9d29231165ad0451c101e6ec12` |
| question_quality_history | 1860 | `9a313e0792d031a0c66a27428b9eec44` |
| assessment_attempts | 7 | `4937325cdfe22bb022b4dad8d38fb879` |
| assessment_attempt_questions | 14 | `0de0f910c30044d1c0cbe595b5294562` |
| assessment_attempt_answer_keys | 14 | `b3279ddac97880a73cd9ba9759113729` |
| assessment_responses | 11 | `f0083e8e1c9b10a7db00850bd2c62ea2` |
| assessment_objective_scores | 11 | `fd103609c7135b7474c7c8d23563afda` |
| assessment_rating_snapshots | 0 | `d41d8cd98f00b204e9800998ecf8427e` |
| smart_notes | 1 | `7f5a8f300cb665b2e4347896cdc8d09c` |
| study_plans | 0 | `d41d8cd98f00b204e9800998ecf8427e` |
| study_plan_days | 0 | `d41d8cd98f00b204e9800998ecf8427e` |

The existing five finalized and two unfinished assessment attempts are unchanged. No real mock/rating history existed at entry; newly created synthetic rating snapshots were compared byte-for-byte before/after planning and retry activity, then removed with their fixture owners. This report does not invent historical ratings.

Final inventory: 442 candidates await academic review, 178 retain structural failure records, zero reviewer assignments, zero eligible published questions and zero mock examination records. All acceptance accounts, their plans/items/history and synthetic private questions were removed. Adaptive plan state/items/history are empty after cleanup. The sole remaining test-owner marker classifies an existing reserved test account; it is neither a synthetic approval nor reviewer authority. No existing account was deleted.

**GO for the Phase 12.9 local development checkpoint. NO-GO for academic question-bank completion, full mock presets or release.** The working application is `http://127.0.0.1:3000/adaptive`. All changes remain uncommitted on `development`; no Phase 12.10 work began.

## Limitations and release requirements

- Zero genuinely approved/published questions remain available for new mock examinations. The 60/120/180 presets remain unavailable; full preset acceptance is unexecuted until reviewed unique content and per-subject inventory exist. This phase does not expand or publish the bank.
- Retention, confidence, priority and practice-state thresholds require educational validation and prospective evaluation. They do not forecast licensure success.
- Curriculum/competency/Bloom mapping quality is inherited; subtopic/suggested relationships still need the previously documented academic review.
- Existing manual study-plan days remain independently accessible; adaptive resource items do not rewrite them. Users should choose one schedule to follow rather than add both schedules' workloads.
- Overdue priority uses the documented objective-review cadence; it is not a validated forgetting curve. Flashcard schedules remain their own self-report mechanism.
- Large-account scaling beyond 10,000 question snapshots, broader browser/device coverage, live AI, real publication/preset acceptance and prior release/regulatory requirements remain outstanding. No remote/release acceptance is claimed.
- No branch, commit, push, merge, deployment, reset, applied-migration rewrite, academic approval bypass or Phase 12.10 work was performed.

## Changed files

New: `src/lib/analytics/adaptive.ts`, `adaptive-context.ts`, `src/app/actions/adaptive-review.ts`, `src/app/(dashboard)/adaptive/page.tsx`, the two migrations above, `tests/unit/phase12-9-adaptive.test.ts`, `tests/e2e/phase12-9-local.spec.ts`, `tests/database/phase12-9-security.sql`, `playwright.phase12-9-local.config.ts`, and this report.

Updated: existing analytics/materialization, flashcard deep-link selection, application navigation, assessment/flashcard/lesson cache invalidation, `tests/unit/phase9-materialize.test.ts` (canonical snapshot compatibility), and `docs/DEVELOPMENT_ROADMAP.md`. README, `.gitignore`, `.qodo`, Git history, dependencies and unrelated files are preserved.
