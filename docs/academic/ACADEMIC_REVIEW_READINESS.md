# Academic review readiness checkpoint

> **UNAPPROVED ACADEMIC DRAFT — 19 December 2026.** This is an offline reviewer handoff, not an academic approval, database import, question publication or production release. No existing learner or production database was accessed.

## What reviewers receive

| Artifact | Rows | Purpose |
|---|---:|---|
| [Reviewer worksheet](review_packet/REVIEWER_WORKSHEET.csv) | 66 | The 60 previously source-ID-mapped samples and six new candidates. Each row includes the complete prompt, draft answer or rubric, rationale/feedback, official-outcome transcription, source pinpoints/URLs, source gate, exact content hash, bundle hash, author field and blank reviewer decision fields. |
| [Direct source map](review_packet/DIRECT_SOURCE_MAP.csv) and [review register](review_packet/DIRECT_SOURCE_REVIEW.csv) | 21 each | Primary-source mapping for the six CLJ and 15 Ethics samples previously lacking local `S#` IDs. The original item text is unchanged. The review register binds each source row to the original sample hash. |
| [Source remediation matrix](SOURCE_REMEDIATION_MATRIX.md) | 15 decisions/observations | Printed PRC conflicts, statute corrections, ambiguous terms and item-level source holds. |
| [Reviewer checklist](ACADEMIC_CONTENT_REVIEW_CHECKLIST.md) | — | Independent academic, legal/scientific, safety and originality checks. |

The 21 direct-citation mappings now have an explicit primary locator and pinpoint proposal: **11 primary-text mapped, eight conditional on an unspecified agency/institution rule, one child-witness effectivity hold, and one source-pinpoint correction required**. ETH-05's original Ch. III §§2.1–2.4 reference concerns professional colleague conduct and does not itself establish authorship entitlement; qualified review must revise the citation/rationale in a **new version**. CLJ-S6 remains on hold until the publication-dependent effectivity of A.M. No. 25-03-23-SC is supported by the required records. These mappings address source traceability, **not** the correctness of all answers.

The source-ID-only triage initially missed **four** older samples with a missing locator or hypothetical governing instrument. [T3-S1 and T3-S2 now link the UN's 1999 victims handbook](https://digitallibrary.un.org/record/414602?ln=en). [T7-S2 now links the National Academies' current fourth edition (2026)](https://nap.nationalacademies.org/pubs/29488/versions/v1.0/modules/module-5.html), replacing an unlinked 2009 edition in its lesson source row. **CDI-07-S2** still cites a hypothetical enabling law that cannot be identified as a real instrument; its worksheet row remains `BIBLIOGRAPHIC_SOURCE_LOCATOR_PENDING`, and the offline validator bars an approval recommendation until its scope/source is clarified. The other 59 older samples have links or DOI resolver URLs, but no independent source-to-claim review has been recorded.

## Offline decision procedure

Run the verified Node runtime, then regenerate the packet in this order:

```powershell
. .\scripts\runtime\activate-node.ps1
node scripts/academic/build-review-packet.mjs
node scripts/academic/build-development-registers.mjs
node scripts/academic/review-workflow.mjs build
node --test scripts/academic/review-workflow.test.mjs
node scripts/academic/review-workflow.mjs rehearse
```

Keep actual reviewer decisions and evidence in an access-controlled directory **outside Git**. A decisions JSON file is an array of objects with `item_id`, `reviewed_sha256`, `reviewed_bundle_sha256`, `reviewer_id`, `decision` (`APPROVE`, `REJECT`, or `REQUEST_REVISION`), `note`, and `decided_at` (ISO timestamp). For an `APPROVE` recommendation, add `reviewer_qualification_evidence`, `source_review_evidence`, and `curriculum_resolution_ref` for any worksheet source gate. These fields must refer to real records; the tool cannot establish professional qualifications or source validity by itself.

An optional separate attribution JSON array supplies `item_id`, `content_sha256`, `review_bundle_sha256`, `author_id`, and `evidence_ref` where actual authorship has been verified. Without it, all worksheet authors remain `UNVERIFIED` and **approval recommendations are rejected**. The validator rejects a reviewer equal to the author, unknown items, duplicate decisions for one reviewed bundle, stale item/bundle hashes, missing reasons/evidence, and pending source status. Reject and request-revision decisions remain available when authorship is unknown. Validate without changing source or database state:

```powershell
node scripts/academic/review-workflow.mjs validate <secured-decisions.json> <secured-attributions.json>
```

The output contains only counts and a SHA-256 digest of the decision file. Preserve that file and digest under the institution's review controls. `APPROVE` means an **offline approval recommendation only**; it does not set an application review status, grant access, publish content, or replace the author-independent server/database approval workflow. A changed item text, answer, rationale, source mapping, competency or source file changes its review bundle and invalidates the old decision. Reviewer identity, qualification, source verification, chronology and institutional authority need operator verification and an appropriate signed audit record before any later import.

## Synthetic-only draft-import rehearsal

`node scripts/academic/review-workflow.mjs rehearse` creates one ephemeral synthetic item **in memory** and exercises all three decision values. It rejects a stale hash, self-approval and missing source-review evidence, then models import as `DRAFT` with `learner_visible=false`, `published=false`, and no database ID. Expected result: one synthetic item, three decisions exercised, three negative decisions rejected, **zero database operations**. This verifies the offline boundary only. It does **not** prove RLS, Supabase import permissions, flashcard exclusion, adaptive exclusion, or rollback.

The later database rehearsal requires a separately verified disposable loopback-only stack, synthetic authors and learners, nonproduction credentials, additive draft-only import, direct API/RLS denial tests, revision/attempt preservation checks, Storage isolation and rollback. Do not point a rehearsal at the secured restored learner database or production. Do not promote an offline recommendation to a database approval automatically.

## Remaining exact actions

1. **Curriculum owner:** obtain dated written interpretation of the [LEA](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_LEA.pdf), [Forensic Science](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Forensic%20Science.pdf), and [Correctional Administration](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Corad_0.pdf) printed conflicts; resolve unclear `DBA`, `TCMP`, and “trial of PDLs” without inventing definitions. Confirm the [2025 Ethics amendment](https://www.prc.gov.ph/sites/default/files/2025-06%20published%20Amendments%20To%20Board%20Resolution%20No.%2002%20%28S.%202024%29%20in%20the%20Subject%20Area%20of%20Criminology.pdf) cell-by-cell.
2. **Legal reviewer:** verify each exact provision, current amendment and effectivity; correct ETH-05 in a new version; obtain the two newspaper publication records for CLJ-S6; keep the [RA 11226](https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/95680) / [RA 11229](https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/7/95785) CDI distinction and [RA 10883 §22 repeal](https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/70217) separate from the printed PRC text.
3. **Qualified subject reviewers:** solve each item blind, assess every distractor and scoring rubric, check Bloom alignment, difficulty intent, accessibility, originality, bias and non-operational scope; record an exact-version decision independent of the verified author. Clarify CDI-07-S2's hypothetical-law scope and each conditional institution/agency rule before recommending approval.
4. **Operator:** verify actual author and reviewer identities/qualifications, secure decision records outside Git, reconcile file drafts to existing database lesson identities through authorized read-only evidence, and seek separate approval for disposable database rehearsal and any eventual import or publication. Keep external AI disabled.

**Verdict:** offline review handoff **GO**; academic approval, database import, learner publication and deployment **NO-GO**.

## Verification recorded for this handoff

The reviewed runtime was Node 26.15.0/npm 11.21.3. The three offline generators produced 37 draft packages, 146 outcomes, 600 allocations, 81 samples, 585 allocation-only slots, 21 direct-source rows and the 66-item worksheet. Four focused Node workflow tests passed, including stale-version, author separation and synthetic draft isolation. The full Vitest suite passed **303/303 across 40 files**. TypeScript and Next.js production build passed; ESLint reported **0 errors and four pre-existing warnings** in the modernize runtime hook. A public Chromium landing smoke passed **1/1** with Supabase environment variables blanked for that process. No authenticated browser, SQL/RLS or database import test was executed for this offline handoff. The synthetic rehearsal is not evidence of database authorization behavior.
