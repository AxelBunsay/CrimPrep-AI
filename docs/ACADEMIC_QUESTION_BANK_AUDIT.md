# Academic Question-Bank Audit

**Instance:** A, read-only; **date:** 10 December 2026; **baseline:** development `f28b8c3`.

## State and disposition

| Classification | Count | Meaning |
| --- | ---: | --- |
| All QA versions | 620 | Preserved candidates, not an exam bank. |
| Structurally pass / requires academic review | 442 | Structural checks only; each still needs genuine human review. |
| Structural validation failures | 178 | 89 `conceptual` + 89 `situational`; both formats are unsupported for the objective examination selector (`invalid_type`). |
| Genuine academic approvals | 0 | No real reviewer assignment or approval exists. |
| Published and exam-eligible | 0 | Presets remain unavailable. |
| Demonstrably corrected versions | 0 | A safe rewrite requires an academic decision about objective format, options, answer, and rationale. No existing version was changed. |

The 442 review-ready records include 430 imported legacy records and 12 original assistant-authored draft versions. The 12 drafts have source locators but are explicitly not academically verified. The validator does not establish answer correctness or source applicability to a particular answer.

## Structural quality checks

Across 620 versions: missing answers **0**, missing explanations **0**, duplicate options **0**, missing source arrays **0**, source metadata missing/unverified/non-HTTPS **0**, missing subject/competency/Bloom identifiers **0**, and subject/competency/revision mapping mismatches **0**. The 178 validation failures are entirely the unsupported-format finding. A missing `options` field on identification questions is compatible with that response format; missing options on conceptual/situational items accompanies their unsupported status and is not repaired by guessing. Duplicate identities have **45 legacy groups / 563 repeated mapping occurrences**, with **zero** groups having conflicting answer identities. Cross-subject shared content has 62 occurrences; it overlaps other duplicate classifications.

Wording quality is not academically certified: **82** versions carry a `wording_review` warning and **6** carry a `negative_wording` warning (the warning sets may overlap). Review these in context; the tags identify human-review work and are not proof that every flagged item is ambiguous or that unflagged items are clear. Automated audit did not certify facts, source-to-answer support, distractor quality, legal currency, copyrighted originality or learning-outcome quality. No independent academic reviewer was assigned to make those judgements.

All 620 difficulty classifications are unclassified. Candidate Bloom labels: Remembering 89, Understanding 351, Applying 166, Analyzing 14, Evaluating 0, Creating 0. These counts do not establish desired distribution or exam readiness. Learner outcome data is not used to calibrate question difficulty.

## Subject and coverage-area inventory

`total / ready / failed` counts are QA-version counts by app coverage area; zero in the eligible column applies to every row. Areas are application taxonomy labels, and exact official TOS mapping still needs academic confirmation.

| Subject | Coverage area | Total | Ready | Failed | Eligible |
| --- | --- | ---: | ---: | ---: | ---: |
| Correctional Administration | Community-Based Corrections | 8 | 6 | 2 | 0 |
| Correctional Administration | Correctional Treatment and Reintegration | 8 | 6 | 2 | 0 |
| Correctional Administration | Institutional Correctional Administration | 10 | 8 | 2 | 0 |
| Crime Detection and Investigation | Case Development and Reconstruction | 14 | 10 | 4 | 0 |
| Crime Detection and Investigation | Crime Scene Management | 14 | 10 | 4 | 0 |
| Crime Detection and Investigation | Cybercrime Investigation Fundamentals | 14 | 10 | 4 | 0 |
| Crime Detection and Investigation | Identification and Comparison | 14 | 10 | 4 | 0 |
| Crime Detection and Investigation | Interview and Information Gathering | 16 | 12 | 4 | 0 |
| Crime Detection and Investigation | Physical Evidence and Chain of Custody | 14 | 10 | 4 | 0 |
| Crime Detection and Investigation | Specialized Investigation Principles | 14 | 10 | 4 | 0 |
| Crime Detection and Investigation | Traffic and Accident Investigation | 14 | 10 | 4 | 0 |
| Criminal Law and Jurisprudence | Criminal Law and Jurisprudence | 32 | 22 | 10 | 0 |
| Criminal Law and Jurisprudence | Criminal Procedure | 33 | 23 | 10 | 0 |
| Criminal Law and Jurisprudence | Evidence in Criminal Cases | 32 | 22 | 10 | 0 |
| Criminal Law and Jurisprudence | Felonies and Criminal Liability | 32 | 22 | 10 | 0 |
| Criminal Law and Jurisprudence | Human Rights Education | 33 | 23 | 10 | 0 |
| Criminal Law and Jurisprudence | Special Penal Laws | 32 | 22 | 10 | 0 |
| Criminology | Crime Prevention and Community Safety | 14 | 10 | 4 | 0 |
| Criminology | Criminological Research and Ethics | 16 | 12 | 4 | 0 |
| Criminology | Criminological Theories | 14 | 10 | 4 | 0 |
| Criminology | Juvenile Justice and Delinquency | 14 | 10 | 4 | 0 |
| Criminology | Penology and Treatment | 14 | 10 | 4 | 0 |
| Criminology | Social Dimensions of Crime | 14 | 10 | 4 | 0 |
| Criminology | Victimology and Victim Protection | 14 | 10 | 4 | 0 |
| Forensic Science | Firearm and Toolmark Evidence | 14 | 10 | 4 | 0 |
| Forensic Science | Forensic Scene Processing | 14 | 10 | 4 | 0 |
| Forensic Science | Forensic Toxicology and Dangerous Substances | 14 | 10 | 4 | 0 |
| Forensic Science | Foundations of Criminalistics | 16 | 12 | 4 | 0 |
| Forensic Science | Medico-Legal Investigation | 14 | 10 | 4 | 0 |
| Forensic Science | Personal Identification | 14 | 10 | 4 | 0 |
| Forensic Science | Questioned Document Examination | 14 | 10 | 4 | 0 |
| Law Enforcement Administration | Community Relations and Public Safety | 14 | 10 | 4 | 0 |
| Law Enforcement Administration | Crisis and Incident Coordination | 14 | 10 | 4 | 0 |
| Law Enforcement Administration | Personnel Administration and Human Resources | 14 | 10 | 4 | 0 |
| Law Enforcement Administration | Police Administration and Organization | 14 | 10 | 4 | 0 |
| Law Enforcement Administration | Police Ethics and Discipline | 16 | 12 | 4 | 0 |
| Law Enforcement Administration | Police Planning and Operations Management | 14 | 10 | 4 | 0 |
| **Total** | **37 application areas** | **620** | **442** | **178** | **0** |

## Existing exam allocation and shortages

The existing weighted allocation order is CLJ / CDI / Criminology / LEA / Forensic Science / Correctional Administration. Each count below is both the target and shortage because eligible published inventory is zero.

| Preset | CLJ (20%) | CDI (20%) | Criminology (20%) | LEA (15%) | Forensic Science (15%) | Correctional Admin. (10%) | Total shortage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 60 | 12 | 12 | 12 | 9 | 9 | 6 | 60 |
| 120 | 24 | 24 | 24 | 18 | 18 | 12 | 120 |
| 180 | 36 | 36 | 36 | 27 | 27 | 18 | 180 |

No questions may be duplicated or shifted between subjects to meet these targets. Once candidates are approved, the TOS crosswalk and unique-identity check still need to pass before publication.

## Academic review queue

All 442 structurally passing versions need a reviewer to verify: answer defensibility; current Philippine law and policy; source support for the exact answer; clear, non-ambiguous wording; quality of distractors; explanation usefulness; official topic/outcome/competency fit; defensible Bloom level; sensitive/safety review; originality and copyright; and duplicate purpose across subjects. The 178 failed versions need a reviewer to decide whether they should be retired or rewritten as new supported-format versions. None should be used for scoring before approval and publication.

Full curriculum sources, methodology, and inventory limitations are in [Phase 13.3 Academic Content Verification](./PHASE13_3_ACADEMIC_CONTENT_VERIFICATION.md). Reviewer access and transitions are in [Academic Reviewer Workflow](./ACADEMIC_REVIEWER_WORKFLOW.md).
