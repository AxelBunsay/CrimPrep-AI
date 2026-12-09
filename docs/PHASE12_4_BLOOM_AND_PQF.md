# Phase 12.4 - Bloom and PQF Integration

## Status

Phase 12.4 is implemented locally. It adds cognitive-level and PQF reference data, deterministic lesson/knowledge-check suggestions, Review Studio cognitive filters, assessment snapshots, and cognitive evidence analytics without claiming official academic verification or PQF qualification.

## Baseline

- Baseline commit: `5edf94239e553200fa73748d5b07644b1a5ccddf`
- Branch: `development`
- App: `http://127.0.0.1:3000`
- Instance-A API: `127.0.0.1:56001`
- Instance-A database: `127.0.0.1:56002`
- External AI: disabled

## Academic foundations

- Revised Bloom six-level taxonomy is sourced from the University of Waterloo teaching-excellence reference.
- RA 10968 establishes PQF and names these domains: knowledge, skills and values; application; and degree of independence.
- PQF domain level-6 descriptors remain suggested pending an accessible official descriptor table.
- Official PRC TOS cognitive distribution text is preserved as source-registry evidence; unverified or inaccessible allocations are not represented as exact facts.
- Completion of lessons or practice tests does not award a PQF qualification or PRC license.

## Bloom data model

Implemented levels:

1. Remembering
2. Understanding
3. Applying
4. Analyzing
5. Evaluating
6. Creating

Related tables:

- `bloom_cognitive_levels`
- `lesson_cognitive_mappings`
- `lesson_knowledge_check_mappings`
- `bloom_attempt_evidence`

Generated and assessment questions retain `bloom_level_id`, `bloom_mapping_status`, `bloom_source_snapshot`, and `pqf_domain_snapshot`.

## Classification inventory

- Learning objectives: 504 mappings.
- Suggested objectives: 488.
- Unclassified objectives: 16.
- Knowledge checks: 608 mappings.
- Suggested knowledge checks: 608.
- All 126 lessons have objective and knowledge-check mappings.

Objective distribution:

- Remembering: 93
- Understanding: 93
- Applying: 142
- Analyzing: 140
- Evaluating: 17
- Creating: 3

Knowledge-check distribution:

- Remembering: 89
- Understanding: 339
- Applying: 166
- Analyzing: 14
- Evaluating: 0
- Creating: 0

These are deterministic application suggestions, not verified academic classifications.

## PQF integration

The three RA 10968 PQF domains are stored for Level 6:

- Knowledge, skills and values
- Application
- Degree of independence

Current mappings: 222 suggested competency-PQF crosswalk rows. Detailed official Level 6 descriptor text is unresolved until an accessible primary official table is available.

## Phase 12.4A PQF reconciliation

Verified reference:

- RA 10968 establishes PQF and the domains of knowledge, skills and values; application; and degree of independence.

Linked but not fully verified:

- PRC 21 May 2026 orientation confirms revised PQF Levels 6 to 8 and a Level Alignment Matrix. It does not publish exact Level 6 descriptor wording or a governing resolution/effective-date instrument.
- TESDA 18 June 2026 announcement confirms a PQF overhaul and revised descriptors. It does not reproduce governing resolution text or exact Level 6 descriptors.
- PSA PSCED Level 6 page was not accessible for text verification.

## Phase 12.4A PQF reconciliation

- Verified: RA 10968 establishes the PQF and names knowledge, skills and values; application; and degree of independence.
- Linked, not fully descriptor-verified: PRC 21 May 2026 orientation on revised Levels 6 to 8 and the Level Alignment Matrix.
- Linked, not fully descriptor-verified: TESDA 18 June 2026 overhaul announcement.
- Inaccessible: PSA PSCED Level 6 page.
- Preserved: baseline RA 10968 domain summaries.
- Added: separate unverified 2026 revision-pending domain records with applicable-from 29 April 2026.
- Unchanged: 504 objective mappings, 608 knowledge-check mappings, 222 competency-PQF mappings, Bloom/assessment evidence, and the 16 unclassified objectives.

Database reconciliation preserves both revisions:

- `ra10968-baseline`: suggested baseline PQF domain summaries applicable from 10 January 2018.
- `2026-revision-pending`: unverified 2026 domain records with applicable-from 29 April 2026 and no supersession claim.

## Lesson interface

The lesson reader displays:

- Suggested objective cognitive level
- Suggested knowledge-check cognitive level
- Classification status
- PQF domain summary
- Clear non-verification notice

## Review Studio

Review Studio includes optional Bloom cognitive-level checkboxes. Filters are stored in `review_sessions.bloom_level_ids` and `bloom_filter_snapshot`.

Existing non-filtered workflows remain unchanged. Cognitive level is independent of question difficulty and format.

## Assessment analytics

New evidence:

- Attempted objective evidence
- Answered and unanswered objective evidence
- Correct and incorrect evidence
- Bloom-level mapping status
- Insufficient-evidence handling

Essay evaluations are excluded from Bloom objective evidence.

## Database and security

- Additive migration `202612090001_phase12_4_bloom_pqf_integration.sql`.
- Owner RLS on Bloom attempt evidence.
- Read-only published/reference Bloom and PQF rows.
- Private study mappings remain owner-scoped.
- Existing assessment answer keys and historical records remain protected and unchanged.

## Testing

- Vitest: 195 passed.
- TypeScript: passed.
- ESLint: passed.
- Production build: passed.
- Authenticated Phase 12.4 browser test: passed.
- Public Playwright: 7 passed, 3 gated local tests skipped.
- Instance-A inventory: 6 Bloom levels, 3 PQF domains, 504 objective mappings, 608 knowledge-check mappings, 222 competency-PQF mappings.
- Deterministic lesson-practice probe created a suggested Bloom snapshot and owner-scoped evidence row.
- Synthetic Phase 12.4 browser and evidence accounts: cleaned.

## Remaining limitations

- PQF supplied URL returned 404; detailed official Level 6 descriptors remain unverified.
- The PRC TOS cognitive distributions cannot be marked official without complete subject-level primary text reconciliation.
- 16 objective mappings remain unclassified.
- Knowledge-check classification remains deterministic and suggested.
- A complete cognitive shortage preview and future Phase 12.9 recommendation engine are not implemented.
