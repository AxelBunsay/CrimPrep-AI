# Academic Question Reviewer Workflow

## Current status

The Phase 12.8 least-privilege workflow is implemented and documented; Phase 13.3 found no evidence requiring an access-control change. Instance A has no assigned real academic reviewer, no genuine approvals, and no published/eligible candidate. This audit did not create a reviewer, role assignment, approval, or publication.

The reviewer route and audit API require the server-resolved reviewer assignment. Ordinary learners cannot assign themselves or use editable profile metadata to gain access. The question-quality tables retain RLS; reviewer answer keys remain restricted. State transitions are server-side and versioned, with history. Synthetic reviewer scope, where used in isolated technical fixtures, is tenant/test-owner constrained and cannot mutate shared academic content. Existing migration policy and security assertions remain the governing evidence; no synthetic actor was used during this audit.

## Review path

1. An authorized administrator provisions a real reviewer assignment through the controlled server-only administration process. Do not make assignment through browser-editable metadata or direct learner write access.
2. The reviewer filters the paginated queue by subject and state, inspects the question, protected answer, explanation, citations/locators and revisions, and checks relevant official TOS and current law.
3. For a structurally invalid question, the reviewer may reject/retire it or create a new version in the same lineage through the existing revision editor. Preserve the original version and its history. Structural validation must run on the new version; it can only yield `requires_academic_review` or `validation_failed`.
4. The reviewer records the required attestations and a substantive, source-specific rationale, then requests approval. The approval action is distinct from validation. A second publication action rechecks current lesson/revision linkage, matching subject, revision-linked competency, Bloom identifier, validator result, assigned approver, attestations and evidence note.
5. Before publication, resolve duplicate identity/answer conflicts and confirm the exact current official topic alignment, source applicability, legal currency, wording, safety, originality and unique-question inventory. Publication remains a human decision.
6. Re-run per-subject eligible inventory and 60/120/180 weighted shortages. A preset remains unavailable while any required subject allocation is short.

## Review responsibilities

Structural checks identify machine-verifiable consistency only. A qualified reviewer is responsible for correctness, legal currency, an unambiguous key, plausible but non-misleading distractors, rationale quality, TOS/outcome alignment, Bloom selection, difficulty classification, safety, copyright and duplicate purpose. Source existence or a prior source-link status is not proof that it supports the keyed answer. Difficulty remains unclassified until justified; response observations are not automatic approval or calibration.

The 442 ready-for-review versions and 178 failed versions are detailed in [Academic Question Bank Audit](./ACADEMIC_QUESTION_BANK_AUDIT.md). No reviewer is currently authorized, so this is a prepared queue rather than completed academic review.

## Required safeguards

- Never approve or publish with a synthetic reviewer account or generated attestation.
- Never treat `requires_academic_review` as an approved state.
- Never edit the existing question in place or alter historical attempt snapshots.
- Never publish proprietary review-center or recalled/licensure-exam items without documented rights and authorization.
- Keep external AI disabled; automated output cannot sign academic approval.
- Preserve reviewer identity, version history, evidence note, attestations and state transitions for audit.

Existing technical test evidence is in [Phase 12.8 QA](./PHASE12_8_AI_QUESTION_QUALITY_ASSURANCE.md). Phase 13.3 did not repeat that synthetic reviewer browser acceptance because it made no workflow or authorization change and no disposable full stack was running.
