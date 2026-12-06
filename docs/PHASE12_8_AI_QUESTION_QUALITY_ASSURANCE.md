# Phase 12.8: Question quality assurance and bank expansion

Verified on 6 December 2026 (Asia/Manila), on `development`, against local instance A only.

**GO for the local QA workflow checkpoint. NO-GO for completion of the expanded, academically reviewed examination bank or release.** No real reviewer has been assigned. No genuine academic approval or real question publication has occurred. The 60/120/180 presets remain unavailable and have not received full preset acceptance.

## Baseline and preserved scope

The clean starting commit was `6cc7e94b54594ca8ea7b3ffaec6b2c00cf562e0a` (`feat(phase-12.7): implement comprehensive mock board examination and performance analysis`). The existing 41 migration versions matched the repository. Work used the existing development branch, application `http://127.0.0.1:3000`, API `http://127.0.0.1:56001`, and PostgreSQL `127.0.0.1:56002`.

Instance A still has **126 lessons and 608 knowledge-check mappings**. Legacy content, duplicate lessons, existing accounts, and historical assessment records were not rewritten or deleted. The previous 114-lesson clean-install policy is unchanged. No reset, remote Testing/production access, branch/worktree creation, dependency upgrade, commit, push, merge, or deployment occurred. Phase 12.9 has not begun. README, .gitignore, .qodo, prior migration files, and Git history are unchanged.

## Why 608 mappings produced only 31 eligible questions

The read-only audit reproduces the former Phase 12.7 view independently of the replacement publication-gated view. Thus its baseline remains reproducible after this change. The 608 rows are mapping occurrences, not 608 unique objective questions.

| Primary classification (mutually exclusive) | Records |
| --- | ---: |
| Previously eligible after old filtering and deduplication | 31 |
| Duplicate content | 337 |
| Generic content shared across subjects | 62 |
| Unsupported objective-exam format | 178 |
| Total | 608 |

Overlapping findings: 563 noncanonical duplicate occurrences, 62 cross-subject occurrences, and 178 unsupported-format occurrences. The unsupported formats are 89 conceptual and 89 situational questions; they are retained and require rewriting into a supported format. Normalization finds 45 content identities before the other restrictions. These overlapping counts must not be summed as exclusions.

The audit found no additional exclusions for missing stored answers, explanations, catalog sources, curriculum links, unpublished/unverified source lessons, or inconsistent revision/mapping metadata. This says nothing about whether a stored answer is factually defensible or a catalog source supports that particular answer. Those remain academic review tasks.

All 608 legacy records have immutable QA version records, source/revision pointers, and persisted record-level classifications. Of these, 430 pass the initial structural checks and 178 fail. The 31 former eligible identities are the first recovery candidates; none was silently grandfathered into academic approval. Exact duplicates remain preserved, with canonical mapping IDs and group sizes.

Reproduce the summary with `node --experimental-strip-types scripts/phase12-8/audit.ts`; add `--records` for the 608 record-level classifications. Designated reviewers can download the persisted audit from `/api/question-quality/audit`. This endpoint excludes answer content and private learner data, denies ordinary users, and uses private/no-store caching. Generated exports are not tracked in Git.

## Implementation and review responsibilities

`src/lib/question-quality/validation.ts` provides reusable Zod validation, option and answer-set consistency, explanation/source requirements, curriculum and Bloom identifier checks, difficulty/basis consistency, wording flags, contradictory exact answer-key detection, and duplicate candidates. Supported formats are multiple choice, true/false, multiple response, and identification. A single-answer item must store one answer, but only academic review can establish that it is the one defensible answer.

Exact identity normalizes Unicode NFKC, case, whitespace, and option order. Answer identities are compared separately, so conflicting keys are flagged rather than guessed. Conservative near-duplicate detection uses token Jaccard overlap at 0.8 with a five-token minimum and reports whether competencies differ. It does not claim embedding-based semantic verification. Differing competency purposes require review; the engine does not delete either candidate. Database uniqueness additionally blocks concurrent Unicode-equivalent publications.

The provider interface has a deterministic local implementation, a disabled external implementation that throws, and mock-provider tests. No external AI call or paid provider was enabled. Automated reports explicitly contain `academicVerified: false`. Automated checks cannot establish factual accuracy, legal currency, source support for a specific answer, semantic contradictions, educational alignment, originality, or safety. Ten explicit review attestations and a substantive evidence note are required for approval.

Review states are `draft`, `validation_pending`, `validation_failed`, `requires_academic_review`, `approved`, `published`, and `retired`. Pending and completed validation transitions are written atomically with separate history entries. Passing structural checks never publishes a question. Approval and publication are distinct actions. Publication rechecks the current published lesson/revision, matching subject, revision-linked competency, cognitive identifier, passing report, assigned approver, attestations, and note.

Question content is immutable. The reviewer editor creates a new version in the same lineage and supports stem, format, options, answers, explanation, linked competency, Bloom classification, estimated difficulty, and source edits. Editing a source clears its source-check status until explicitly rechecked. Original versions and exam snapshots remain intact. The queue is paginated and filterable; protected detail screens show validation evidence, provenance, classification, and transition history.

Difficulty distinguishes easy/moderate/difficult/unclassified author estimates from empirical observations. Bloom is never converted into difficulty. Empirical evidence uses the latest answered observation per learner on the exact QA version, exposes aggregate counts only, retains insufficient-evidence status below 30 learners, and never automatically assigns a difficulty class. Even 30 observations are descriptive evidence, not calibration. Query failures display unavailable evidence rather than fabricated zero counts.

## Original draft expansion and sources

Twelve original, assistant-authored practice drafts were added, two per subject. Their cited passages were checked; **they are not human-academically-verified content**. All remain `requires_academic_review`, with unclassified difficulty and proposed curriculum/Bloom alignment. They contain conceptual, legal, ethical, evidential-limit, research-method, and humane-treatment questions, without operational wrongdoing instructions. They are not official PRC questions or copied review-bank material.

The checked source texts are:

- [1987 Constitution, Supreme Court E-Library](https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/3/353): Article III, sections 1 and 14(2), cited version 2 February 1987.
- [RA 6713, Supreme Court E-Library](https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/6474): sections 4(A)(1) and 4(A)(4), original enactment dated 20 February 1989. Applicability and amendments still require academic review.
- [NIJ Eyewitness Evidence guide](https://www.ojp.gov/pdffiles1/nij/178240.pdf): introduction, printed page 2/PDF page 13, on reliability limits and the guide's nonmandatory legal status. This 1999 US guide is not represented as Philippine law.
- [NIST DNA Mixtures explainer](https://www.nist.gov/feature-stories/dna-mixtures-forensic-science-explainer): the sections on probabilistic genotyping and whether DNA is related to a crime; original questions address inference limits only.
- [NIJ CrimeSolutions Glossary](https://crimesolutions.ojp.gov/about/glossary): Assignment Type and Correlation entries. The source is explicitly marked archived/no longer updated; only the cited methodological concepts are used.
- [UN A/RES/70/175](https://mandates.un.org/mandate/A/RES/70/175?subject=Non-Custodial+Sanctions): annex rules 1 and 24(1), adopted 17 December 2015.

Exact locators and known cited-version dates are stored. Unknown revision dates stay null. Legacy reference publication dates are not misrepresented as current applicable revisions. Source-text checks do not certify legal currency. The local importers are idempotent for their instance-A records and never approve or publish. They intentionally require instance A's 608-row inventory; clean-install content import is not claimed as tested in this phase.

## Inventory and preset availability

| Subject | Legacy mappings | Former eligible identities | Added drafts | Awaiting academic review | Structural failures | Final published/eligible | 180-question shortage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Criminal Law and Jurisprudence | 192 | 11 | 2 | 134 | 60 | 0 | 36 |
| Crime Detection and Investigation | 112 | 4 | 2 | 82 | 32 | 0 | 36 |
| Criminology | 98 | 4 | 2 | 72 | 28 | 0 | 36 |
| Law Enforcement Administration | 84 | 4 | 2 | 62 | 24 | 0 | 27 |
| Forensic Science | 98 | 4 | 2 | 72 | 28 | 0 | 27 |
| Correctional Administration | 24 | 4 | 2 | 20 | 6 | 0 | 18 |
| Total | 608 | 31 | 12 | 442 | 178 | 0 | 180 |

There are 620 QA versions after fixture cleanup: 442 awaiting academic review and 178 validation failures. There are zero real approvals, published versions, eligible questions, and assigned reviewers. The drop from 31 legacy eligible questions to zero is the explicit academic-publication gate required for Phase 12.8; it does not delete those questions or invalidate earlier attempts. New real mock examinations are unavailable until publication resumes after genuine review.

| Practice preset | Status | Shortages in CLJ/CDI/Criminology/LEA/FS/CA order |
| --- | --- | --- |
| 60 | Visible, unavailable; no full preset acceptance | 12 / 12 / 12 / 9 / 9 / 6 |
| 120 | Visible, unavailable; no full preset acceptance | 24 / 24 / 24 / 18 / 18 / 12 |
| 180 | Visible, unavailable; no full preset acceptance | 36 / 36 / 36 / 27 / 27 / 18 |

These are application practice targets. The existing weighted-allocation engine is unchanged; questions are never duplicated and subject weights are never redistributed to fill a shortage. The authenticated fixture examination contained six unique synthetic questions, one per subject under the existing integer-allocation rule. It is software acceptance evidence only, not six approved real questions or preset acceptance.

## Database and security

Current official [Supabase changelog](https://supabase.com/changelog.md), [RLS documentation](https://supabase.com/docs/guides/database/postgres/row-level-security.md), and [function documentation](https://supabase.com/docs/guides/database/functions.md) were consulted. No upgrade was required or performed.

Five additive migrations were applied using the CLI against the verified loopback PostgreSQL target:

| Version | Purpose |
| --- | --- |
| 202612100008 | QA records/history/reviewer scope, guarded transitions, publication-gated catalog and exam snapshots, aggregate evidence |
| 202612100009 | Correct BEFORE-trigger comparison of a stored generated fingerprint; immutable inputs remain guarded |
| 202612100010 | Additional Unicode-normalized publication uniqueness |
| 202612100011 | Trusted server SELECT access to shared competency metadata needed by the publication check |
| 202612100012 | Restrict every synthetic actor mutation, including validation, to that actor's test scope |

The final ledger is **46/46 exact repository version matches**, retaining all 41 prior versions. No migration-history repair or applied-file rewriting occurred. Runtime issues were corrected by subsequent migrations: stored generated columns are computed after BEFORE triggers, and the existing service role lacked SELECT on `exam_competencies`. The latter grant adds only shared curriculum read access; it assigns no academic reviewer or database role to a learner.

All three QA tables have RLS enabled. Authenticated users can read only their own reviewer assignment, with no client assignment or mutation grants. Assigned reviewers can read shared QA records and their own test scope; ordinary users cannot read protected candidate answers. Reviewer identity is derived from authenticated server context, never browser-supplied actor IDs. Privileged transition and evidence RPCs are invoker functions with empty search paths and no PUBLIC/anon/authenticated execution grants. Role claims in user-editable metadata confer no reviewer access.

Synthetic reviewers cannot mutate real content, even validation; their published fixtures are eligible only for their own test owner. Final cleanup leaves no synthetic reviewer, fixture version, or Phase 12.8 account. The `ensure_rls` event trigger and the other existing event triggers remain enabled. No RLS policy or security trigger was disabled.

Transitions use row locks and expected state versions. Publication also uses advisory locking and unique indexes for identity and lineage. Attempts snapshot QA version IDs, exact citations, lesson/revision IDs, competencies and content; answer keys remain in the existing protected store. Retiring/revising a source does not rewrite a submitted attempt.

## Actual verification

| Check | Final result |
| --- | --- |
| Full Vitest suite | 228/228 passed across 32 files; previous 212 preserved, 16 QA tests added |
| Authenticated Phase 12.8 Playwright | 1 comprehensive scenario passed, final run 17.3 seconds |
| Public browser regressions | 7/7 passed, including four viewport sizes |
| ESLint | Passed |
| TypeScript | Passed |
| Production build | Passed, including QA queue/detail and protected audit route |
| Ledger, inventory, RLS and event triggers | Passed as recorded above |
| Git diff/status | Whitespace check passed; development branch retained; index empty; intended changes only |

Authenticated coverage includes synthetic reviewer assignment; ordinary-user self-assignment and metadata escalation denial; read/write/RPC denial; malformed/missing-source validation failure; draft and approved-but-unpublished exclusion; browser validation/approval/publication; duplicate-click races; concurrent Unicode-equivalent publication of different records (one winner, one uniqueness rejection); exact duplicate rejection; denial of synthetic actions on shared records; ordinary-owner exclusion of test questions; all three disabled presets; six-subject weighted examination creation; protected answer keys; cross-account snapshot isolation; answer saving and scoring; version-specific empirical evidence; retirement; browser revision creation; unchanged historical snapshots; immutable-content mutation rejection; history ordering; and ordinary-user page/API denial.

Initial failed runs exposed the generated-column ordering issue, missing curriculum read grant, a deliberately conflicting negative fixture that needed its own stem, and browser-test label/session selectors. These were fixed, not ignored. A timed-out run's two synthetic accounts were identified by exact IDs/emails and removed with only their scoped fixtures. The final run completed normal cleanup. The previous Phase 12.6/12.7 timed-expiry acceptance was not unnecessarily repeated; this phase preserves that timer implementation and does not claim new timed-expiry evidence.

## Changed files

- `src/lib/question-quality/{validation,provider,context}.ts`
- `src/app/actions/question-quality.ts`
- `src/app/(dashboard)/question-quality/page.tsx`
- `src/app/(dashboard)/question-quality/[id]/page.tsx`
- `src/app/api/question-quality/audit/route.ts`
- `src/components/question-quality/revision-editor.tsx`
- `src/app/(dashboard)/mock-exams/page.tsx`
- `src/components/mock-exams/configuration.tsx`
- `src/components/layout/app-shell.tsx`
- `src/components/flashcards/flashcard-workspace.tsx` (focused acceptance correction)
- `scripts/phase12-8/{audit.sql,audit.ts,import-legacy.ts,import-originals.ts,original-drafts.ts}`
- The five migrations listed above.
- `tests/unit/phase12-8-question-quality.test.ts`
- `tests/e2e/phase12-8-local.spec.ts`
- `tests/e2e/phase12-8-acceptance.spec.ts`
- `playwright.phase12-8-local.config.ts`
- This report and `docs/DEVELOPMENT_ROADMAP.md`.

## Remaining release requirements

1. Explicitly authorize real academic reviewers through the controlled administrative path. No existing account is implicitly authorized.
2. Review the 31 recovery identities first, resolve duplicate/competency purposes, rewrite unsupported formats where appropriate, and verify each answer, explanation, source applicability and exact revision. Review the 12 new drafts independently.
3. Publish genuinely approved unique content across all six subjects until each target is met. Do not use synthetic attestations or structural pass results as academic approval.
4. Run authenticated 60/120/180 preset acceptance only as each real subject inventory becomes sufficient.
5. Retain unclassified difficulty until evidence supports an appropriate estimate or calibration. The current 30-learner threshold is descriptive only.
6. Expand duplicate-review retrieval before the accessible active inventory reaches 1,000: current validation fails closed at that cap instead of checking a silently truncated peer list. No external semantic or factual AI verifier is available.
7. Preserve earlier academic/regulatory, external-AI, and production-release blockers. Clean-install import and release deployment are outside this local checkpoint's acceptance.

The workflow checkpoint can proceed to genuine academic review. **Phase 12.8 question-bank expansion remains incomplete and NO-GO for full preset/release acceptance.**

## Focused final acceptance audit

The requested final acceptance audit was performed on 6 December 2026, without changing the branch, migration ledger, security controls, or publication requirements. **GO for local Phase 12.8 technical acceptance. NO-GO for academically completed question-bank expansion and full preset/release acceptance**, pending the academic work listed above.

### Functional evidence and corrections

| Requested check | Evidence and outcome |
| --- | --- |
| Learning Mode | Created ordinary built-in lesson practice while the published mock bank was empty; saved a correct answer, received immediate feedback, reloaded, submitted, and verified the stored objective score. Passed. |
| Regular review assessments | Started ordinary Exam Mode, navigated away, resumed through the review launcher, verified feedback stayed hidden, and submitted. Both ordinary test attempts finalized successfully. Passed. |
| Smart Notes | Created a private manual note, revised and approved its transcription, reloaded it, verified persisted text/status, and checked anonymous denial. Passed. Private note approval is distinct from shared academic-question approval. OCR/upload processing was unchanged and was not unnecessarily repeated. |
| Flashcards | Created a manual deck/card, revealed the answer, rated recall, checked saved scheduling, and created a lesson-derived deck. A genuine async race was fixed: card creation is disabled until the new deck is created and selected, and repeated deck creation is disabled while pending. Passed. |
| Historical mock results and ratings | No mock rows or weighted-rating snapshots existed at audit entry. Isolated private legacy-attempt fixtures exercised history links, results, six-subject ratings and Learning Analytics while the real published bank remained zero. Stored question bodies, scores and rating rows compared equal before/after revisiting history and analytics. This verifies the compatibility path, not nonexistent historical production rows. Passed within that explicit evidence limit. |
| Zero-question state | All three presets and new-exam submission are disabled; server creation also returns `insufficient_questions`. Replaced the misleading suggestion to choose another count with an explicit explanation that no approved/published questions exist, academic publication is required, and existing attempts/results remain accessible. Passed. |
| Unfinished attempts | A private legacy fixture resumed from history, retained its saved flag after reload, and finalized without consulting current bank eligibility. A second fixture used a real one-minute server deadline: late response saving was rejected, and reopening finalized it as expired. No clock or deadline manipulation was used. Existing unfinished user attempts were not opened or changed. Passed. |
| 178 invalid candidates | Every record has a stored error with code `invalid_type` and nonempty explanatory text: 89 conceptual and 89 situational items. The queue now shows failure details. The editor now explicitly displays unsupported formats instead of visually defaulting to a valid format while retaining an invalid hidden value. A synthetic copy was corrected into a new draft revision without changing its original version or publishing it. Passed. |
| 442 review-ready candidates | An assigned synthetic reviewer read all 442 through 18 deterministic pages without omissions or duplicate IDs. Browser tests verified page navigation and subject-filter retention. Added subject filtering and an ID tie-breaker to pagination; state filtering and per-question review controls remain. Synthetic access did not approve or modify any real candidate. Passed. |
| Synthetic cleanup and privilege residue | Final counts: zero QA reviewer assignments, synthetic QA versions, approved/published QA versions, approval/publication history entries, and Phase 12.8 test accounts. Real reviewer access remains unassigned. Passed. |

The legacy-history fixtures were created only inside disposable synthetic owners' private assessment data. They were explicitly labelled as fixtures, used existing lesson-practice machinery to construct snapshots, and were removed afterward. No question was inserted into the shared published bank, no academic approval was fabricated, and the normal new-mock gate was explicitly tested to reject the fixture owner.

### Preservation and regression evidence

Before/after ordered row digests and counts matched exactly for 15 tables: lessons, knowledge-check mappings, assessment attempts, attempt questions, protected answer keys, responses, objective scores, weighted-rating snapshots, mock examinations, Smart Notes, flashcard decks/cards, and all three QA tables. The existing seven regular attempts (five submitted, two unfinished), 14 question/key snapshots, and 11 response/score rows are unchanged. The 620 QA versions and 1,860 existing QA history entries are unchanged. Instance A retains 126 lessons and 608 knowledge-check mappings.

The focused authenticated file contains two passing scenarios covering the matrix above, with final passing runs after the corrections. Public Playwright regression passed 7/7; Vitest passed 228/228; ESLint, TypeScript and the production build passed. Git whitespace/status checks passed. The migration ledger remains 46/46, with no migration added during this audit; `ensure_rls` remains enabled.

Test harness corrections included waiting for completed page navigation and distinguishing form controls from Next.js route announcements. These were not reported as application regressions. The actual product corrections are the flashcard creation race, explicit empty-bank guidance, unsupported-format display, and reviewer queue triage/pagination improvements.

No commits, pushes, merges, deployments, resets, remote database access, automatic publication, real reviewer assignment, or Phase 12.9 work occurred. Earlier academic and release blockers remain open.
