# CLJ Content Progress — Batch 1

**Status: DRAFT ONLY — NO APPROVAL, DATABASE WRITE OR PUBLICATION.**
**Updated:** 17 December 2026. Branch: `development`.

## Completed in this batch

| Deliverable | Status | Evidence / scope |
|---|---|---|
| PRC rendered-column correction | Complete | Crosswalk now states the six Bloom columns explicitly, preserves blank leading columns, and distinguishes published values from the derived amended Criminology aggregate. CDI `[0,30,50,16,3,1]`; Criminology base `[0,30,50,17,2,1]`; original ethics `[0,1,10,4,0,0]`; amended ethics `[0,2,11,2,0,0]`; derived aggregate `[0,31,51,15,2,1]`. |
| CLJ outcome transcription | Complete as draft | All 33 numbered outcomes across six topics transcribed from rendered official CLJ Annex A, with each outcome's item count and R/U/Ap/An/E/C allocation. Topic and subject totals reconcile to 100 items and `[11,19,50,18,2,0]`. |
| CLJ Topic 1 learning material | Draft complete | Four measurable objectives; agency/prosecutor/court/BJMP–BuCor discussion; definitions; example; misconception corrections; takeaways; four separate formative exercises with feedback/mapping; source-to-claim matrix. |
| CLJ Topic 2 learning material | Draft complete | Five measurable objectives; constitutional/statutory rights and remedy distinctions; examples; misconceptions; takeaways; five separate exercises with feedback/mapping; source-to-claim matrix. |
| Legacy CLJ rationale correction | Editorial proposal included | Corrects the seed inconsistency: prompt requests three checks while rationale says four. Proposed explanation lists exactly three; historical migration and database remain unchanged. |
| Assessment exercise minimum | Updated | Short lessons: at least two separate exercises. Full-length lessons: at least four varied formative checks, with feedback and objective/outcome mapping. Integrated TOS assessment remains separate. |
| CLJ Topics 3–6 | Draft complete | Book I; Book II; Criminal Evidence; Criminal Procedure and Court Testimony. Each draft includes the exact topic outcomes/allocations, objectives, substantive discussion, definitions/comparisons, conceptual examples, misconceptions, takeaways, formative exercises with feedback and mapping, and a source-to-claim matrix. |
| Integrated CLJ blueprint | Draft complete | All 100 assessment slots mapped outcome-by-outcome and cognitive-level-by-cognitive-level to the published TOS. Six original multiple-choice formative samples include plausible distractors, defensible keys, rationales, mappings and sources. They are not published-bank questions. |

## Official source and transcription method

The CLJ mapping is based on the rendered table in [PRC Annex A: Criminal Law and Jurisprudence](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_CLJ.pdf), pp. 1–5. The six Bloom columns are read in their printed order; blank cells are retained as blank/zero rather than shifting later values. Outcome-level vectors sum independently to each printed topic vector, and all six topic vectors sum to the printed subject vector. The mapping document is a transcription/blueprint only; it does not establish that existing application lessons meet an outcome.

Lesson legal claims use linked primary or authoritative materials (1987 Constitution, Republic Acts, Supreme Court rules, and DOJ issuances). Each lesson includes an explicit source-to-claim table and legal-review limitations. Statutory text and controlling doctrine must be checked again at approval because law can change and application is fact-sensitive.

For the procedural update, this batch checked the Supreme Court's recognition of DOJ authority over its 2024 NPS PI/inquest rules, DC 015 and DC 028 references, the 2019 Rules on Evidence, and the Supreme Court's Revised Rule on the Examination of Child Witnesses, A.M. 25-03-23-SC. The revised child-witness rule has a publication-triggered effective date. A prior secondary report stated **23 November 2026**, but authenticated evidence of both newspaper publication dates is unavailable; the exact effective date remains unconfirmed.

## 126-record editorial inventory — BLOCKED, not inferred

`LESSON_EDITORIAL_INVENTORY.csv` currently contains its header only. No IDs, titles, active revisions, objectives, citations, fingerprints, TOS links or dispositions were fabricated.

The inventory requires read-only access to the authorized restored local database. At this checkpoint Docker Desktop's Linux engine is unavailable; the authorized restored API and PostgreSQL endpoints are not listening. The original Instance A remains stopped. Starting Docker/Desktop or a compose stack from this session was avoided because the daemon's other project/container restart state cannot be inspected while it is unavailable, and the user prohibits touching Instance B. No database was contacted or changed.

**Operator action needed:** start Docker Desktop under the operator's control, ensure only the authorized restored project `crimprep-restored-20261212` is started (do not start Instance B or the default Supabase project), and verify its loopback-only listeners remain the secured restored endpoints. Then the inventory can be generated from read-only SELECTs against lesson, active revision, objective, source-reference and competency mapping tables, with content fingerprints calculated over public lesson content only. Do not include learner/account tables or private records in the export.

## CLJ authoring status

All six CLJ topics now have draft learning materials. Topics 3–6 completed in this continuation:

| Topic | PRC allocation | Draft coverage |
|---|---:|---|
| 3. Criminal Law (Book I) | 20 items | RPC general principles, felony structure, participation, stages, circumstances, penalties and extinction, with current-law caveats. |
| 4. Criminal Law (Book II) | 30 items | TOS offense categories, protected interests, distinctions and current special laws; non-graphic, statutory-source-led discussion. |
| 5. Criminal Evidence | 18 items | Current Evidence Rules, proof standards, classifications, admissibility, offers/objections, documentary evidence and sufficiency. |
| 6. Criminal Procedure and Court Testimony | 22 items | Jurisdiction, constitutional rights, DOJ 2024 PI/inquest framework, bail through trial, testimony and revised child-witness rule. |

The 100-item blueprint maps slots to the official allocation, but does not claim that 100 item texts have been authored. Six original MCQ samples and lesson formative exercises are supplied for instructional review. Item writing beyond the samples, answer-key validation and qualified academic approval remain future requirements. Lesson formative work is distinct from the integrated blueprint.

## Draft status and next review gates

- All six lessons, the outcome crosswalk and integrated blueprint remain **unapproved academic drafts**.
- Qualified legal/subject-matter reviewers must verify legal text, exact pinpoints, current amendments, doctrine, source relevance, objective difficulty and accessibility.
- The PRC CLJ table column positions and outcome allocations were visually checked during authoring; an independent legal/academic review remains required before operational use.
- The editorial rationale correction is not applied to historical migrations or live records. If a live record is confirmed to contain the inconsistency, repair must use a new reviewed revision through the authorized workflow.
- Nothing in these files approves or publishes examination questions. No external AI was used or activated, and no database write occurred.

## Verification performed

- Compared the official CLJ PDF's rendered table column positions to each outcome vector and checked arithmetic reconciliation.
- Rechecked relevant current primary legal sources, including the RPC as amended, RA 10951, RA 11648, RA 11862, RA 11479, RA 11053, RA 11313, the 2019 Evidence Amendments, current DOJ-NPS PI/inquest issuances and A.M. 25-03-23-SC.
- Confirmed the repository branch is `development`; no Docker, database, tests, migrations, commits, pushes, merges or deployments were run because the task prohibited infrastructure access and changes are academic documentation only.

## Outstanding requirements

### Final correction addendum — 17 December 2026

- Corrected TOS 2.1 to Analyzing and 2.5 to Applying. Updated CLJ-006/010, Human Rights objectives, exercises and mappings. Topic 2 and subject aggregates remain `[0,0,3,2,0,0]` and `[11,19,50,18,2,0]`.
- Removed the unsupported constitutional Article 14 citation in Book I and expanded plurality-of-crimes distinctions (RPC Art. 48 complex crime, special statutory composite offense, successive offenses and continued-crime doctrine).
- Strengthened Book II distinctions and added RA 11648 (source S3) to Exercise 4's references.
- Explained equipoise/equiponderance and added the DOJ-NPS prosecutorial quantum, distinguishing it from judicial probable cause and trial proof beyond reasonable doubt. Separated Rule 113 arrest from Rule 126 search procedure.
- For A.M. 25-03-23-SC, §36, the publication-triggered rule is verified; authenticated proof of both newspaper publication dates was not obtained. Exact effectivity is explicitly **unconfirmed**, replacing the earlier unsupported certainty.

1. Populate `LESSON_EDITORIAL_INVENTORY.csv` only after separately authorized read-only access to the restored local database becomes safely available; it remains header-only and excludes private learner data.
2. Obtain independent CLJ faculty/legal review of exact outcome transcriptions, statutes, amendments, pinpoints, current procedural rules, item quality, distractors and mappings.
3. Decide whether to author the remaining 94 full item texts after reviewer feedback; the current blueprint is a 100-slot mapping plus six MCQ samples, not a 100-question bank.
4. If approved, use normal versioned academic review and publication controls; nothing here authorizes database changes, question approval or publishing.
