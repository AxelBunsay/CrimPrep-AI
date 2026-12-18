# Proposed Learning Library Integration Plan

**Status: PROPOSAL ONLY — no application change, database operation, migration, publication, or learner-record change is authorized by this document.** All 37 subject-topic packages and assessment samples remain **UNAPPROVED ACADEMIC DRAFT**.

## Purpose and non-goals

This plan describes a controlled path from reviewed academic files to a versioned Digital Learning Library entry. It does not make mappings semantic, approve content, approve examination questions, or authorize any database write. Preserve current lesson IDs, revisions, competency/source links, learner progress, bookmarks, snapshots and assessment history. Do not rewrite historical migrations or replace existing records destructively.

## Approval gates

| Gate | Required evidence | Exit rule |
|---|---|---|
| 0. Packet readiness | All 37 topics listed; subject crosswalk and discrepancy register attached; version/date recorded | Missing material or unresolved source issue is explicitly assigned to a reviewer; no implicit pass. |
| 1. Curriculum-owner decision | Exact PRC Annex/amendment comparison, topic/outcome mapping, Bloom-cell review; written resolution or accepted source limitation | No guessed semantic mapping or silent numerical correction. For conflicts, decision is explicit and versioned. |
| 2. Subject-matter review | One qualified reviewer per subject, and specialist review for law, medicine, forensics, corrections/therapy or other sensitive content | All material claims, objectives, examples and limitations reviewed; changes returned to author and re-reviewed. |
| 3. Sources and legal currency | Claim-to-source ledger, current primary text, exact pinpoints, effective date, link status, technical-standard edition/status | Publication-dependent or unclear sources remain blocked until verified or are removed/qualified. |
| 4. Assessment review | Independent answer verification; source/distractor audit; item-level objective/TOS/Bloom map; answer balance; rubric moderation | Each individual item has documented status. Blueprint allocation does not substitute for item approval. |
| 5. Safety, ethics and accessibility | Non-harmful scope, anti-bias, dignity/privacy, referral boundaries, reading/accessibility review, originality | Any safety/rights concern blocks that lesson or exercise until corrected and reviewed. |
| 6. Academic approval | Version-specific signed/reproducible approval record by authorized academic approver | Approval applies only to identified files and revision hashes. It is not inferred from comments or a checklist. |
| 7. Isolated technical rehearsal | Approved fixture in disposable environment; import/preview, authorization, rendering, links, revision and rollback checks | No production learner data or publication state is touched; every expected control passes. |
| 8. Publication authorization | Separate product/content-owner authorization through the established workflow | Only approved version is visible. Question publication is a separate, explicit academic gate. |
| 9. Post-release review | Monitoring, feedback, source-change trigger, correction/withdrawal owner and review date | Withdraw or mark under review if a controlling source changes or an error is substantiated. Preserve history. |

## Proposed record model and workflow

1. **Prepare a review package.** For each topic include official source/version, outcomes and cognitive cells, objectives, teaching text, examples, exercise set, source-to-claim matrix, safety limits, unresolved items and document hash/revision. Keep the separate Criminology Ethics pilot explicitly linked as Topic 4, not copied into another draft.
2. **Track decisions outside the live library first.** Use a review register with reviewer qualification, role, date, claim/item references, decision, requested correction and evidence. Do not use a database approval flag as a substitute for review.
3. **Create a new version after review.** Preserve the current library record and learner history. A new revision references the prior revision; keep old objective mappings and user snapshots stable. Do not delete or merge the previously identified duplicate pairs as part of content approval.
4. **Separate lesson approval from question approval.** Mark lesson status and each formative/integrated item status independently. Unapproved or reviewer-only items must not be returned by student-facing exam queries.
5. **Stage with synthetic data.** Import only reviewer-approved fixtures into a disposable, isolated stack; verify schema validation, rendering, links, objective mappings, authorization, progress continuity and rollback. Do not restore learner data for this work.
6. **Preview before release.** Academic approver checks final rendered content and the exact version identifiers. Product owner separately authorizes publication. Store the approval event and source version; do not automatically publish on file import or approval recommendation.
7. **Release incrementally.** If separately authorized, release a single approved topic/version first, monitor error and learner feedback, and retain a withdrawal path. Expand only after the integration checks pass. Do not equate success for one topic with approval of the remaining subjects.

## Proposed test and regression plan (not executed in this audit)

### Documentation and content-package checks

- Validate 6 subjects, 37 topics, exact outcome IDs, source versions and the six subject-level 100-slot maps.
- Compare every slot count and R/U/Ap/An/E/C cell to the approved crosswalk decision; preserve discrepancies as metadata until resolved.
- Reject duplicate IDs, unmapped outcomes, missing source IDs, absent required lesson sections, invalid URLs/metadata, non-UTF-8 text and accidental publication labels.
- Confirm formative exercises are separate from integrated slots and every item has objective/outcome/Bloom/source mapping, answer rationale or rubric, and approval status.
- Run static language/safety checks as prompts for human review only; do not treat automated classification as proof of safety or accuracy.

### Application tests required after approval (not run now)

- **Unit:** content schema/version parser; required metadata; source references; objective/outcome mapping; state transitions; approved/unapproved question filtering; answer key and rubric serialization.
- **Authorization/security:** student, reviewer, editor and approver permissions; ordinary users cannot approve/publish; reviewer least privilege; users cannot see drafts or another user's private notes/progress; owner-based RLS and private Storage remain enforced.
- **Integration:** preview rendering; approved lesson retrieval; revision migration behavior; no backfill overwrites history; rollback returns prior approved revision; failed import leaves no partial publication.
- **Assessment:** no synthetic item or unapproved question enters an eligible exam; scored responses reference immutable item/version snapshots; weighted ratings/history do not change; correct source/rubric version shown to reviewer.
- **Browser/regression:** student view for each approved content type; desktop/tablet/mobile; navigation and accessibility; Smart Notes, Learning/Exam Modes, flashcards, review/analytics and protected routes remain functional.
- **Data-preservation:** compare pre/post lesson IDs, revisions, competency/source links, progress/bookmarks/snapshots, assessment attempts and Storage metadata; no learner record deletion or alteration.
- **Release checks:** full affected unit suite, typecheck/lint/build, relevant Playwright suite, database-security assertions and migration-ledger check whenever implementation/database work is separately authorized.

## Rollback and correction controls

- Disable visibility of the newly released revision using the authorized publication workflow; restore the prior approved revision without deleting the new revision or its review record.
- Keep immutable source package, approval event, release time, migration/version identifier, and content hash so a rollback is verifiable.
- If a legal/scientific claim is disputed, label the affected revision under review, prevent new assignment, preserve existing learner work, route a correction to qualified reviewers, and publish only a separately approved revision.
- Never solve a content defect by resetting learner data, rewriting a historical migration, disabling RLS, or overwriting completed learner snapshots.

## Explicitly open before integration

- Resolve or document authorized decisions for Criminology, LEA, FS, CA and CDI PRC discrepancies in `FINAL_ACADEMIC_CONTENT_AUDIT.md`.
- Verify current legal publication/effectivity and statutory text, notably the 2026 Child Witness rule and full current RA 10592 IRR.
- Recheck current forensic consensus standards and distinguish registry drafts from published standards.
- Complete qualified review of all 37 lessons and every sample item; validate answer keys, distractors, rubrics, accessibility, anti-bias and originality.
- Complete the 126-record ID-level inventory only under separately authorized read-only database access; current inventory remains incomplete and historical duplicate findings do not authorize deletion.
- Obtain version-specific academic approval and separate explicit publication authorization.

**Current state:** No integration was performed. The previous 297-unit-test baseline is historical evidence only; the test plan above has not been executed.
