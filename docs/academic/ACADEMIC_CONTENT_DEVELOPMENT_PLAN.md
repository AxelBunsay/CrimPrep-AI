# Academic draft development and review sequence

> **UNAPPROVED ACADEMIC DRAFT — version 1, 19 December 2026.** Scope: offline source reconciliation and item authoring. This does not approve a question, calibrate its difficulty, assign a database lesson ID or authorize an import.

## Coverage and remaining work

The deterministic [packet](review_packet/README.md) maps **37 topic packages** to **146 distinct numbered PRC outcomes**, and six 100-slot blueprints to those outcomes. The separate [slot plan](review_packet/SLOT_DEVELOPMENT_PLAN.csv) contains every one of the **585 allocation-only slots**. The other **15** slots link to the unapproved Professional Ethics draft. The [six new original candidates](NEW_ASSESSMENT_DRAFTS_V1.md) have proposed slot references but do **not** fill their slots or change published availability.

| Subject | Topics | Outcomes | Allocation-only slots | Source-sensitive gate |
|---|---:|---:|---:|---|
| Criminal Law and Jurisprudence | 6 | 33 | 100 | Child-witness rule effectivity and legal pinpoints |
| Criminology | 7 | 29 | 85 | 2025 Ethics amendment and Code pinpoints |
| Crime Detection and Investigation | 8 | 27 | 100 | PRC statute mismatch and legal currency |
| Law Enforcement Administration | 6 | 23 | 100 | PRC weight/item conflicts and model terminology |
| Forensic Science | 7 | 22 | 100 | Conflicting published aggregate and undefined `DBA` |
| Correctional Administration | 3 | 12 | 100 | Conflicting aggregate and ambiguous terms |
| **Total** | **37** | **146** | **585** | **No publication until resolved per item** |

The 585 unfilled cells distribute as **R35 / U145 / Applying290 / Analyzing86 / Evaluating26 / Creating3**, in the same Bloom order used by the crosswalks. This is a *cognitive allocation*, **not** a difficulty distribution. A harder question need not be a higher Bloom task; difficulty must be estimated by qualified reviewers, piloted only after authorization, and calibrated from suitable response data.

## Prioritized authoring queue

The [item-level plan](review_packet/SLOT_DEVELOPMENT_PLAN.csv) marks **28 P0**, **159 P1**, and **398 P2** cells. These are editorial sequencing labels, not academic validity judgments:

1. **P0 source resolution (28):** hold drafting of answers that depend on unresolved interpretation of CDI 4.4, LEA 2.2–2.3, FS 1.1, or CA 1.3/3.1. Record the source decision in the [remediation matrix](SOURCE_REMEDIATION_MATRIX.md), including version and responsible curriculum owner, before finalizing keys. Other safe conceptual teaching may proceed without defining the uncertain term or repeating the erroneous statute.
2. **P1 rights, ethics and foundations (159):** prioritize due process, rights-based communication, child protection, professional ethics, public-service accountability, scientific uncertainty and dignified correctional practice. Use distinct scenarios and measurable objectives for each slot; avoid repeating a sample stem with reordered options.
3. **P2 breadth and balance (398):** complete the remaining exact outcome/cognitive cells, covering underrepresented distinctions and limitations as well as core concepts. Rights, legality, safety and accuracy still apply; P2 means sequence, not reduced review rigor.

For each outcome, maintain an item design sheet listing **official TOS wording, the detailed cell vector, lesson objective, scope boundary, specific primary source and version, proposed stem, correct answer or scoring rubric, reason each distractor is wrong, misconception tested, accessibility/bias check, author, reviewer, and revision history**. Keep the printed official source and any editorial/legal correction in separate fields. Source IDs from a lesson matrix are pointers, not evidence that a claim is supported.

## Existing 81 samples

The [sample triage register](review_packet/FORMATIVE_SAMPLE_TRIAGE.csv) records all **81** by ID, source file and line: **62** keyed MCQs and **19** rubric responses. **60** have a local `S#` mapping and are structurally reusable as *review inputs*; **21** (six CLJ and 15 Ethics) use direct citations now paired with an [item-level primary-source map](review_packet/DIRECT_SOURCE_MAP.csv). One of those 21 has a substantive pinpoint defect, one a publication-effectivity hold and eight depend on an unspecified institution/agency rule. **66** older samples sit outside blueprint slots; **15** Ethics items are explicitly linked to unapproved slots. No sample was independently solved, scientifically validated or approved in this phase. Therefore **zero** samples are academically reusable for learners yet. Reviewers should separately assess the existing answer, distractors, rationale, Bloom level, legal/scientific currency and the rubric's scoring consistency. Special review is needed for CLJ-S6's child-witness timing and subject-wide unresolved PRC discrepancies. Do not count these 81 samples as 81 filled exam slots.

## Draft and review gates

1. **Draft v1:** author original, safe and non-graphic content; map exact outcome/cell and primary source pinpoint; mark unapproved. The six new candidates demonstrate this format but require revision if review finds weak distractors or source mismatches.
2. **Editorial check:** independently solve MCQs without seeing the key; verify every option, legal/scientific claim and date; test whether Applying/Analyzing/Evaluating/Creating tasks truly elicit that work. Resolve source discrepancies in writing. Record candidate-file hash, diff and new version when a stem or key changes.
3. **Qualified review:** use a subject-matter reviewer who is independent of the author, plus legal or scientific specialist where relevant. Record reviewer identity in the authorized workflow, decision, date, exact approved hash, source version and reasons. Never fabricate approval in Markdown or fixtures.
4. **Separate technical import gate:** only after verified lesson-ID reconciliation, additive revision design and isolated security/regression rehearsal. Preserve attempts and existing progress. Publication requires a distinct authorized transition; unapproved drafts must remain invisible to practice, flashcards, mock exams and adaptive review.

## Tooling and reproducibility

Run `node scripts/academic/build-review-packet.mjs`, then `node scripts/academic/build-development-registers.mjs`. The first verifies 37/146/600/81 and produces the base packet; the second checks all 585 unfilled cells, all 81 samples and the six candidate references. It writes only offline CSVs under `docs/academic/review_packet/`. Neither tool connects to a database or changes a learner-facing route. Re-run after any lesson, crosswalk, blueprint or sample edit and inspect changed hashes and rows before review handoff. The [review checklist](ACADEMIC_CONTENT_REVIEW_CHECKLIST.md) remains the human signoff guide.

**Outstanding academic requirements:** written resolution of PRC source conflicts, legal effectivity/currency verification, item-by-item blind solving and source support, scientific/forensic and correctional scope review, difficulty calibration, independent reviewer assignment, verified existing lesson-ID mapping, and separate import/publication authorization. Current verdict: **offline review preparation GO; academic approval and learner publication NO-GO**.
