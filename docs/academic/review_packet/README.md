# Academic item review packet

**Status: UNAPPROVED ACADEMIC DRAFT.** This packet is an offline editorial artifact. It is neither an import manifest nor authorization to expose content to learners. The named draft files and crosswalks must travel with the packet; each draft hash in the inventory and slot register identifies the precise text reviewed. A changed file invalidates the corresponding review record.

## Registers

| File | Rows | Meaning |
|---|---:|---|
| `DRAFT_INVENTORY.csv` | 37 | One file-based topic package per PRC topic. Criminology Topic 4 links to the separate Professional Ethics revision with four lesson components. `database_lesson_id=UNMAPPED` and `active_revision=UNKNOWN` are intentional. |
| `OUTCOME_REGISTER.csv` | 146 | One numbered outcome transcription per subject, with its detailed cell vector, PRC Annex URL and source draft. These are not independent academic approvals of wording or Bloom placement. |
| `SLOT_REGISTER.csv` | 600 | The six 100-slot allocations. `ALLOCATION_ONLY_NOT_AUTHORED` means **no actual question exists for that slot**. Criminology slots 036–050 link to 15 unapproved `ETH` draft items; they do not become published items by that link. |
| `FORMATIVE_SAMPLE_REGISTER.csv` | 81 | Full text, draft key or rubric, outcome, cited source text, original file/line, and review status for 62 MCQ and 19 constructed-response samples. These samples are separate from the 600 allocation slots, except the explicit 15 Ethics links. |
| `FORMATIVE_SAMPLE_TRIAGE.csv` | 81 | Original structural queue. Sixty have local source IDs; the other 21 use direct citations now mapped in the companion register below. No key is independently validated. |
| `SLOT_DEVELOPMENT_PLAN.csv` | 585 | Every allocation-only slot, exact outcome/Bloom cell, editorial priority, source gate and uncalibrated difficulty. Six candidate references remain unreviewed proposals, not filled slots. |
| `DIRECT_SOURCE_MAP.csv` / `DIRECT_SOURCE_REVIEW.csv` | 21 each | Item-level primary citation proposals for six CLJ and 15 Ethics samples, plus original sample hashes. Conditional policies, effectivity and one pinpoint correction remain review gates. |
| `REVIEWER_WORKSHEET.csv` | 66 | The 60 original source-ID-mapped samples and six new candidates, with full question, draft key/rubric, rationale, competency, sources, exact item/bundle hashes and blank reviewer decision fields. |

All `review_status` / `reviewer_status` fields are `UNREVIEWED`, and `author_identity=UNVERIFIED`; no author, reviewer, decision, or approval date has been fabricated. Keys are **draft answer keys**. They require blind independent solving and source checks. A `RUBRIC` key indicates an open response with a scoring guide, not a single-letter answer. The `source_matrix_ids` column enumerates a lesson's available source rows; it is not proof that each row supports every linked item. `cited_source_text` preserves each sample's actual source/mapping statement for the reviewer. Empty `source_ids_in_item` means the item cites a direct legal/source name or needs a precise source-ID mapping; it must not be treated as source verified.

## Reproduction and validation

From the repository root with the verified project Node runtime active:

```powershell
node scripts/academic/build-review-packet.mjs
```

The generator reads local Markdown only, checks six subject vectors, 37 topic files, 146 distinct numbered outcomes, every 001–100 slot, exact per-outcome Bloom allocations, 81 sample blocks, draft labels, source-ID references where present, and sample key/rubric presence. It writes only the four CSV files in this directory. It does **not** connect to Supabase or change application code, learner data, approval states, or published content. To test output in another isolated directory, pass that path as the first argument and compare file hashes with the checked packet.

Then run `node scripts/academic/build-development-registers.mjs` to validate the 585-slot editorial plan and 81-sample triage, and generate the two additional CSVs above. See [development sequence](../ACADEMIC_CONTENT_DEVELOPMENT_PLAN.md), [source remediation](../SOURCE_REMEDIATION_MATRIX.md) and [six new unapproved candidates](../NEW_ASSESSMENT_DRAFTS_V1.md).

Run `node scripts/academic/review-workflow.mjs build` to verify the 21 direct-source rows and generate the worksheet. Run `node --test scripts/academic/review-workflow.test.mjs` and `node scripts/academic/review-workflow.mjs rehearse` for the offline version/decision and synthetic draft-boundary checks. See [review readiness and decision procedure](../ACADEMIC_REVIEW_READINESS.md). None of these commands accesses a database or records an academic approval.

## Discrepancy and qualified-review queue

| ID | Source evidence | Required decision |
|---|---|
| `CRIM-2025` | [2024 PRC Criminology Annex](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Criminology.pdf) and [2025 Ethics amendment](https://www.prc.gov.ph/sites/default/files/2025-06%20published%20Amendments%20To%20Board%20Resolution%20No.%2002%20%28S.%202024%29%20in%20the%20Subject%20Area%20of%20Criminology.pdf) | Confirm the amended cells; retain `[0,31,51,15,2,1]` as a **derived** total, not a PRC-published aggregate. Confirm the [official professional Code's](https://www.prc.gov.ph/sites/default/files/2024-07%20published%20%282%29%20crim.pdf) duplicate Chapter IV `2.3` numbering without silently renumbering it. |
| `LEA-PRINT` | [PRC LEA Annex](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_LEA.pdf) | Resolve heading/topic weight 15% versus printed final weight 20%, and outcome 2.2/2.3 weight/item inconsistencies. Confirm any locally chosen four-model taxonomy independently. |
| `FS-AGGREGATE` | [PRC Forensic Science Annex](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Forensic%20Science.pdf) | Resolve opening `[17,13,50,14,5,1]` versus detailed/final `[9,21,51,16,2,1]`; heading 15% versus final weight cell 100; the undefined `DBA` term; current standards status. |
| `CA-AGGREGATE` | [PRC Correctional Administration Annex](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Corad_0.pdf) | Resolve printed aggregate `[5,26,49,13,7,0]` versus detailed `[10,20,50,10,10,0]`, and ambiguous “trial of PDLs” / TCMP terminology. |
| `CDI-STATUTE` | [PRC CDI Annex](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_CDI.pdf), [RA 11226](https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/95680), [RA 11229](https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/7/95785), and [RA 10883](https://lawphil.net/statutes/repacts/ra2016/ra_10883_2016.html) | The Annex's outcome 4.4 cites RA 11226 in a child-safety context, while RA 11226 concerns PHILCOMSAT and RA 11229 concerns child passengers. Retain the printed TOS separately from the legal correction. RA 10883 §22 repeals RA 6539; do not teach the latter as currently operative. |
| `CLJ-RULE` | [PRC CLJ Annex](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_CLJ.pdf) and the draft's cited child-witness rule | Verify publication-dependent effectivity and current procedural pinpoints before approving the item or lesson. |

The PRC discrepancies are **source-level blockers**, not arithmetic errors to be repaired by changing a blueprint cell. A curriculum owner must record a dated, versioned resolution. Philippine legal, scientific, corrections, ethics, safety, accessibility and item-writing reviewers must separately verify the draft claims, answer keys, distractors, rubrics and source pinpoints. Reviewers must be independent of the author under the server/database approval controls.

## Import gate

The old `LESSON_EDITORIAL_INVENTORY.csv` is deliberately header-only because it requires read-only extraction of existing database lesson IDs, revision IDs, objectives, source links, duplicate fingerprints and current mappings. A Markdown topic is not an existing database lesson identity; the Professional Ethics file alone contains four proposed lesson components. Do not fill the old CSV by guessing IDs or treating the 37 topic packages as the historical 126 lesson records.

No draft import is needed to assemble or review this packet. Any later import rehearsal needs: (1) a completed ID-level existing-lesson inventory from an authorized read-only copy, (2) qualified and independent approval of exact draft hashes and source discrepancies, (3) an isolated loopback-only disposable stack with synthetic accounts, (4) additive draft/under-review records with no learner grants, (5) direct API/RLS attempts proving learner denial and reviewer-only preview, (6) rollback and data-preservation comparisons, and (7) separate publication authorization. The current packet intentionally has no SQL, credentials, service key, approval flag, or runnable import operation.
