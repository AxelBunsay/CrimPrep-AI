# Phase 12.7 Comprehensive Mock Board Examination

## Baseline and scope

Baseline: `83baa2e6932e598b944fea7e7dd922569168d53f` on `development`. The initial working tree and index were clean; the local `origin/development` reference matched. No remote operation was performed to refresh that reference. Instance A's 38 migration versions matched all 38 baseline files. The existing Phase 8 assessment player, locked save/finalization RPCs, Phase 9 evidence, Phase 12 curriculum/Bloom mappings, and Phase 12.6 rating engine are reused.

The user approved acceptance using the largest supported custom six-subject examination because the deduplicated bank cannot support the named presets. The 60/120/180 presets remain visible and unavailable. No existing curriculum record was removed, no source content fabricated, and no external AI activated.

## Question eligibility and allocation

Only published, verified lessons in published modules with their current published revision, matching knowledge-check mapping, revision-linked competency mapping, and a verified academic-reference link are eligible. Objective formats are multiple choice, true/false, multiple response, and identification. Open-ended conceptual/situational prompts are excluded from this objective exam pool.

The bank fingerprints question type, normalized prompt and options, deduplicates repeated lesson content, excludes conflicting answer variants, and conservatively excludes generic identical questions shared across different subjects. This avoids assigning one identical question as independent evidence to multiple sections. Catalog verification flags are reused; they are not a new independent academic review. Current inventory is 31 eligible question identities.

| Subject | Weight | Eligible unique | 21-question allocation | Shortage: 60 | Shortage: 120 | Shortage: 180 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Criminal Law and Jurisprudence | 20% | 11 | 5 | 1 | 13 | 25 |
| Crime Detection and Investigation | 20% | 4 | 4 | 8 | 20 | 32 |
| Criminology | 20% | 4 | 4 | 8 | 20 | 32 |
| Law Enforcement Administration | 15% | 4 | 3 | 5 | 14 | 23 |
| Forensic Science | 15% | 4 | 3 | 5 | 14 | 23 |
| Correctional Administration | 10% | 4 | 2 | 2 | 8 | 14 |

Allocation reuses `allocateWeightedCount`: floor each quota, then assign remaining items by descending fractional remainder, breaking ties by policy sort order. The database independently calculates the same allocation, validates all subject capacities, and requires six nonempty sections for comprehensive exams. Counts always total the request; shortages never cause weight redistribution. The maximum supported comprehensive count is **21**. A subject-specific exam supports up to that subject's eligible count. Duration accepts 1?360 minutes; default is 30. All configurations are application-defined practice, not official PRC lengths or schedules.

Difficulty filtering is unavailable because this source bank lacks reviewed difficulty metadata. Configuration and question provenance explicitly mark this as unclassified; the existing generated-question schema still requires an internal easy/intermediate/hard value, so missing source difficulty uses its existing practice compatibility value `easy`. That internal value is not presented as a reviewed difficulty judgment. Source-provided supported difficulty is preserved.

## Workflow and snapshots

`/mock-exams` exposes configuration, capacity/shortage tables, unfinished attempts, results, comparable history, subject trends, and recurring incorrect/unanswered counts. Creation uses one database transaction and the existing `start_assessment_attempt` function. It stores immutable configuration, policy ID/version, allocation, duration and selection version, plus source lesson/revision IDs, reference IDs, competency mapping IDs and stored Bloom classifications in the existing question snapshot pipeline.

The existing player handles previous/next, numbered navigation, flags and progress. Mock-only additions provide subject navigation, submission access from any question, serialized immediate saves, visible save failures, and submission after queued saves finish. Server time adjusts the display; the existing PostgreSQL deadline check under an attempt row lock remains authoritative. The client submits at natural expiration. Closing all browser tabs does not create a background worker: expired attempts finalize when resumed/submitted; database checks reject late edits regardless. No unattended scheduler was added.

The Phase 12.6 rating action pins mock results to the policy selected at creation, including when that policy later retires. Original objective scores remain intact. Results show the existing totals/raw percentage/completion duration plus subject accuracy, weights/contributions, benchmark gap, subminimum subjects, and subject/coverage/competency/lesson/Bloom observations. Incorrect and unanswered evidence remain distinct. Results link to relevant library lessons, existing retry actions, Mistake Review, Flashcards and analytics. No Phase 12.9 prioritization engine is introduced.

History compares matching configurations and policy IDs only; subject-only exams never get a comprehensive rating. Recurrence counts describe observed stored examinations, not independent mastery evidence. Selection is deterministic, so repeated exposure can affect later scores. The history UI shows up to 100 examinations; existing immutable scores and question metadata form the structured evidence for later analysis.

## Migration and security verification

Applied sequentially through Supabase CLI against explicit `127.0.0.1:56002/postgres`:

- `202612100005_phase12_7_mock_examinations`: trusted-only question-bank view, owner-readable immutable configuration table, transactional exam creation.
- `202612100006_phase12_7_mock_catalog_access`: narrowly scoped service-role read access to six existing curriculum/reference tables required by the security-invoker bank view.
- `202612100007_phase12_7_mock_provenance`: preserves stored Bloom classifications and additional reference/competency provenance in the creation function.

Each migration was generated with the CLI, ordered after the existing future-dated migration sequence, and applied only after exact pre-ledger verification. No applied migration was rewritten. Final ledger: **41 versions matching 41 files**. Instance A retains **126 lessons / 608 knowledge-check mappings**. Existing clean-install curriculum migrations remain unchanged at the accepted 114 distinct lessons / 536 checks baseline; a new complete clean-stack replay was not performed.

New table RLS restricts client reads to the owner. Clients cannot create/update/delete configuration rows, execute creation RPCs, read the trusted bank, or read protected attempt answer keys. The creation function uses security invoker and an empty search path, requires the service role, and receives an owner authenticated by the Server Action. No role attributes, RLS bypass settings or event triggers were altered. Existing finalization row locks and immutable rating guards are retained. Stored question bodies omit answers and explanations before finalization.

Official guidance consulted: [Supabase changelog](https://supabase.com/changelog.md), [RLS and security-invoker guidance](https://supabase.com/docs/guides/database/postgres/row-level-security), and [database migrations](https://supabase.com/docs/guides/deployment/database-migrations). No relevant client-library upgrade was needed; dependencies remain unchanged.

## Functional evidence

Authenticated synthetic instance-A testing demonstrated a 21-question comprehensive examination with allocation 5/4/4/3/3/2, unique question fingerprints, source/revision/competency/Bloom provenance, navigation, persisted flags and responses, resumption, correct/incorrect/unanswered scoring and manual submission. A controlled response set of one correct CLJ answer, one incorrect answer and 19 unanswered produced a **4.00% simulated weighted rating**, with original objective counts preserved.

A four-question subject exam expired naturally after one minute, without changing its timer row, and produced an incomplete comprehensive rating. Concurrent first-time submissions produced one 21-row objective score set. Cross-owner reads and protected-key reads were denied. Rating/configuration updates were rejected. Offline save failure was displayed; reconnection, explicit retry and refresh retained the response. Two matching comprehensive examinations displayed comparison and recurrence evidence. Synthetic users and their test-owned records are cleaned by their exact created IDs; designated persistent accounts remain untouched.

Development failures caught and corrected: missing trusted curriculum read grants; a stale saved indicator while another save remained pending; server-time render lint violations; nullable test-row TypeScript assertions. Test-harness failures included going offline before the player loaded, a route-announcer alert locator collision, and cleanup after browser closure. Final run results are recorded below; these intermediate failures are not represented as passing runs.

## Outstanding requirements

Reviewed, unique, source-backed question expansion is required for every named preset. No 60-, 120-, or 180-question preset has end-to-end acceptance; only their allocations and shortage rejection have been tested. Academic classifications and difficulty require further review. Existing regulatory, external-AI, accessibility/load, and production release blockers remain open. No Phase 12.8/12.9 work, database reset, remote Testing/production access, branch/worktree creation, commit, push, merge or deployment was performed.

Application: http://127.0.0.1:3000/mock-exams


## Final verification and disposition

**GO for the user-approved custom-examination development checkpoint; not full preset or production acceptance.**

| Final check | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Vitest | 212 (31 files; previous 207 retained) | 0 | 0 |
| Authenticated local Playwright | 2 scenario tests | 0 | 0 |
| Public Playwright regression | 7 | 0 | 0 |

TypeScript, ESLint, production build and Git whitespace validation passed. Migration verification matched all 41 files to all 41 ledger versions. Post-cleanup database checks returned zero mock examination records, zero remaining run-created synthetic accounts, zero public tables without RLS, and denied authenticated access to the bank view and creation RPC. HTTP application checks and authenticated tests used the existing local server.

Unexecuted: end-to-end 60/120/180 presets (insufficient eligible unique questions), an independent clean Supabase-stack replay, unattended closed-browser expiration scheduling, live-AI/provider tests, remote/production deployment tests, and production load/accessibility sign-off. Preset allocation and shortage rejection were executed for all three presets. Earlier failed development/harness runs are explained above and were followed by passing final runs; none is silently counted as a pass.

Changed files:

- `src/app/(dashboard)/mock-exams/page.tsx`
- `src/app/actions/mock-exams.ts`
- `src/lib/mock-exams/planning.ts`
- `src/components/mock-exams/configuration.tsx`
- `src/components/mock-exams/results.tsx`
- `src/components/review/assessment-player.tsx`
- `src/components/layout/app-shell.tsx`
- `src/app/(dashboard)/assessments/[attemptId]/page.tsx`
- `src/app/(dashboard)/assessments/[attemptId]/results/page.tsx`
- `src/app/actions/weighted-ratings.ts`
- `supabase/migrations/202612100005_phase12_7_mock_examinations.sql`
- `supabase/migrations/202612100006_phase12_7_mock_catalog_access.sql`
- `supabase/migrations/202612100007_phase12_7_mock_provenance.sql`
- `tests/unit/phase12-7-mock-exams.test.ts`
- `tests/e2e/phase12-7-local.spec.ts`
- `playwright.phase12-7-local.config.ts`
- `docs/DEVELOPMENT_ROADMAP.md`
- This report.

The index remains empty. Work is uncommitted on `development`; README, .gitignore, .qodo, dependencies, prior migration files and Git history were preserved.

A final reconnect regression additionally verified that a successful save on another question does not clear an earlier failed save: submission remains blocked until the failed question is saved. That focused authenticated test, the subsequent production build/TypeScript check, and ESLint passed. Original Unicode text in pre-existing files was preserved during final diff review.
