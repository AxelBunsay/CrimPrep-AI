# Phase 12.3 - Enhanced PRC TOS and Competencies

## Status

Phase 12.3 implementation is complete at the local application foundation level. It adds versioned competency infrastructure and application-defined coverage mappings without claiming unverified PRC competency requirements.

## Verified baseline

- Git branch: `development`
- Baseline commit: `9c077732b8c47c274bf74831ce5daa4a762e1d79`
- Application: `http://127.0.0.1:3000`
- Supabase instance A API: `http://127.0.0.1:56001`
- Supabase instance A database: `127.0.0.1:56002`
- External AI providers: disabled

## Regulatory source registry

### Verified

- Republic Act No. 11131, the Philippine Criminology Profession Act of 2018.
- PRC 30 July 2025 advisory listing all six LEC subject areas and weights.
- Resolution No. 02, series of 2024, evidenced by all six official subject-annex PDFs text-extracted from the linked PRC Criminology page.
- Resolution No. 06, series of 2025, text-verified from the official amendment PDF; it applies to August 2025 and subsequent examinations.
- Resolution No. 07, series of 2025, text-verified from the official PDF; its schedule/subject-weight adjustment applies to August 2025 and subsequent examinations.
- Six official subject TOS annex PDFs: CLJ, CDI, Forensic Science, Criminology, LEA, and Correctional Administration.

### Not verified

- No unsupported Practice Outcome beyond the text-verifiable top-level TOS topic name is marked verified.
- The PRC Criminology page remains a general professional-board portal and not a complete substitute for primary resolution content.

## Phase 12.3A official source reconciliation

### Verified primary source reconciliation

- Supplied PRC Criminology professional page: [https://prc.gov.ph/Pages/PRBv4/Criminologyv3.htm](https://prc.gov.ph/Pages/PRBv4/Criminologyv3.htm)
- Resolution No. 02 s. 2024: evidenced by the six official subject-specific TOS annex PDFs linked from that page. The annex header records January 22, 2024 and Resolution 02 evidence is recorded as effective from April 16, 2024.
- Resolution No. 06 s. 2025: verified from the official amendment PDF at [the PRC PDF link](https://www.prc.gov.ph/sites/default/files/2025-06%20published%20Amendments%20To%20Board%20Resolution%20No.%2002%20%28S.%202024%29%20in%20the%20Subject%20Area%20of%20Criminology.pdf). It amends Criminology Professional Conduct and Ethical Standards for August 2025 and subsequent examinations. Exact publication/effective date remains date-qualified.
- Resolution No. 07 s. 2025: verified from [the official PDF](https://www.prc.gov.ph/sites/default/files/2025-07%20Adjustments%20in%20the%20Schedule%20of%20the%20Criminology.pdf). It is dated July 18, 2025 and applies to August 2025 and subsequent schedules.

### Subject annex sources

- [Criminal Law and Jurisprudence](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_CLJ.pdf)
- [Crime Detection and Investigation](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_CDI.pdf)
- [Forensic Science](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Forensic%20Science.pdf)
- [Criminology](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Criminology.pdf)
- [Law Enforcement Administration](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_LEA.pdf)
- [Correctional Administration](https://www.prc.gov.ph/sites/default/files/ANNEX%20A_Corad_0.pdf)

### Actual mapping counts

- Application-defined competencies: 37.
- Verified official top-level TOS competencies: 37.
- Official lesson mappings: 126.
- Application lesson mappings: 126.
- Verified competency source links: 112.
- Official inventory by subject: CLJ 6, CDI 8, Criminology 7, LEA 6, Forensic Science 7, Correctional Administration 3.

No detailed PRC competency descriptions, item counts, cognitive distributions, or official scoring rules were fabricated.

## Curriculum hierarchy

Existing hierarchy:

`Exam subject -> 37 application coverage areas -> 114 modules -> 126 lessons`

Phase 12.3 adds:

`Exam subject -> coverage area -> competency -> learning resources -> assessment evidence`

## Competency inventory

- 74 competency records: 37 application-defined and 37 verified official top-level TOS topics.
- 37 application-defined competencies.
- 37 verified official competencies.
- 126 application competency-to-lesson mappings.
- 126 verified official competency-to-lesson mappings.
- 112 official competency source links.
- Existing lesson knowledge checks remain linked through their lessons.
- Personal Smart Notes and uploaded materials remain supported through existing source-specific tables and owner-scoped mappings.

Each competency is labeled as application-defined and explicitly described as not an official PRC requirement.

### Verified official inventory

- Criminal Law and Jurisprudence: 6 top-level TOS topics.
- Crime Detection and Investigation: 8 top-level TOS topics.
- Criminology: 7 top-level TOS topics, including Professional Conduct and Ethical Standards amended by Resolution 06 s. 2025.
- Law Enforcement Administration: 6 top-level TOS topics.
- Forensic Science: 7 top-level TOS topics.
- Correctional Administration: 3 top-level TOS topics.

## Database changes

Migration:

`202612080001_phase12_3_enhanced_tos_competencies.sql`

Adds or extends:

- Regulatory metadata on `exam_source_references`.
- Coverage area, competency type, evidence strength, and sorting metadata on `exam_competencies`.
- `competency_lesson_mappings`.
- `competency_smart_note_mappings`.
- `review_session_competency_sources`.
- `competency_attempt_evidence`.
- Assessment question snapshot fields for coverage area, blueprint ID/version, mapping status, and source snapshot.
- An application-defined competency read policy.
- Before-insert snapshot propagation for lesson-derived competency suggestions.
- After-score objective evidence recording for correct, incorrect, and unanswered responses.
- Service-role privileges required by trusted server actions.

The migration is additive and replay-safe for the current instance-A implementation.

## Review Studio integration

The PRC TOS fields now expose optional competency selection for application-defined competencies. Verified official mappings remain possible only after a verified official competency is available.

Selected competency provenance is stored on review drafts and saved/generated TOS sessions using `review_session_competency_sources`. The source snapshot includes blueprint ID and version, competency ID, verification status, competency type, and source provenance.

## Assessment provenance

Assessment attempt questions now capture:

- Coverage area.
- Blueprint ID and version.
- Mapping verification status.
- Source mapping snapshot.

The existing subject and competency fields remain unchanged. Historical assessment snapshots are not rewritten.

## Competency analytics

Competency evidence distinguishes:

- Insufficient evidence.
- Attempted objective questions.
- Correct objective responses.
- Incorrect objective responses.
- Unanswered objective responses.

Pending essay evaluations are excluded from objective competency evidence.

One lesson-practice flow produced one weak-history evidence set containing both answered and unanswered objective evidence and application-defined mapping status.

## Security

- Private competency Smart Note mappings are owner-RLS protected.
- Competency review source provenance is owner-RLS protected.
- Competency evidence is owner-readable and server-only for mutation.
- Application-defined competency records are read-only to authenticated users.
- Verified competency records remain restricted to verified mappings.
- Assessment answer keys remain protected.
- No external provider credentials are used.

## Testing

- Phase 12.3 unit test file added.
- Full Vitest suite: 189 tests passed across 27 files.
- TypeScript: passed.
- ESLint: passed.
- Production build: passed.
- Public Playwright: 7 passed, 1 gated local test skipped.
- Public auth spec rerun: 6 passed after the parallel-suite timeout was isolated.
- Authenticated Phase 12.3 Playwright: 1 passed.
- Local SQL reconciliation: 37 application competencies, 37 verified official competencies, 126 application mappings, 126 verified official lesson mappings, 112 competency source links.
- Authenticated Phase 12.3A browser reconciliation: 1 passed.
- Lesson-practice assessment evidence flow: passed; evidence count 2 for an answered and unanswered objective snapshot.
- Synthetic Phase 12.3 accounts and drafts: cleaned.

## Remaining limitations

- Detailed practice-outcome descriptions remain partially mapped: only top-level TOS topic names are marked verified official; subtopics and cognitive distribution remain outside the reconciliation.
- Publication/effective dates for Resolution 06 require primary publication evidence for an exact effective date.
- Competency confidence values are not fabricated; application mappings use evidence strength and manual review labels.
- HEIC, scanned-PDF, handwriting accuracy, external AI, and interactive flashcards remain outside this phase.
- Phase 12.9 adaptive weakness prioritization is not implemented.
- Production migration and Phase 11 release reconciliation remain pending.
