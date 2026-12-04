# Phase 7.5 PRC TOS Integration

## Scope

PRC TOS Review is an educational practice mode alongside unchanged Custom Review. The active blueprint is versioned as `PRC_LEC` v1. User-selected subject weights are normalized over the selected areas; objective and essay counts are apportioned independently using the largest-remainder method. Remainder ties follow the official subject order. If a requested total is smaller than the selected area count, some areas receive zero questions and the UI identifies that limitation.

Generation requires ready material mapped by the owner to every selected area receiving at least one question. Each subject allocation is generated from that area's own mapped chunks. The database trigger assigns the resulting question's blueprint subject and rejects chunks mapped only to a different area. Existing quota reservation, provider-attempt accounting, finalization, and protected answer storage remain in use. The TOS path never enables AI by itself; live AI remains disabled unless separately configured and verified.

The coverage dashboard reports official relative weights, owner-mapped ready materials, verified competency mappings, missing material coverage, and practice-question counts. It does not report mastery, pass probabilities, or predictive scores.

## Verified PRC Data

The PRC advisory, posted 30 July 2025, lists these subject weights and states that the adjustments apply to the August 2025 and succeeding examination schedules:

| Official subject area | Weight |
|---|---:|
| Criminal Law and Jurisprudence | 20% |
| Crime Detection and Investigation | 20% |
| Criminology | 20% |
| Law Enforcement Administration | 15% |
| Forensic Science | 15% |
| Correctional Administration | 10% |

Source: [PRC advisory dated 30 July 2025](https://www.prc.gov.ph/article/adjustments-schedule-criminology-and-correctional-administration-subjects-august-2025-lec).

The advisory links a PDF labeled PRC Resolution No. 07 s. 2025; its contents were not text-verified in this implementation. PRC Board Resolution No. 02 s. 2024 and No. 06 s. 2025 were cited in the project request but their source documents and relevance to these weights were not independently verified. The migration stores these references with explicit linked/unverified or unverified status. No competency descriptions, subtopic weights, cognitive-level distributions, or official question counts are seeded.

## Data Model

Migration `supabase/migrations/202612030002_prc_tos.sql` creates:

- Versioned blueprints, official subject areas, source references, and future competency records.
- Read-only reference-data privileges for authenticated users; unverified competencies are not exposed as verified data.
- Owner-RLS material-to-subject/competency mappings.
- Blueprint-pinned review-session allocations and generated-question subject/competency references.
- A trusted insert trigger that assigns each generated question to its allocation slot and validates that all cited source chunks are mapped to that subject.

The corrected TOS migration is applied to CrimPrep-AI-Testing as remote version `20261202194624`, name `phase75_prc_tos_corrected`. The local artifact currently uses version `202612030002`; it was not reapplied during validation and must not be applied to production.

## Migration-History Reconciliation

Read-only inspection of `supabase_migrations.schema_migrations` on CrimPrep-AI-Testing returned these seven applied versions:

| Local migration artifact | Remote applied version and name | Reconciliation note |
|---|---|---|
| `202612020001_profiles.sql` | `20261202145312 profiles` | Preserve the local filename; use this mapping during deployment preparation. |
| `202612020002_review_workspace.sql` | `20261202145323 review_workspace` | Preserve the local filename; use this mapping during deployment preparation. |
| `202612020003_profiles_backfill.sql` | `20261202145331 profiles_backfill` | Preserve the local filename; use this mapping during deployment preparation. |
| `202612020004_ai_generation.sql` | `20261202161137 phase7_ai_generation_corrected` | Preserve the local filename; use this mapping during deployment preparation. |
| `202612030001_phase7_permissions.sql` | `20261202173449 phase7_test_quota_service_role_grants` and `20261202175013 phase7_permissions` | Preserve the local filename. It combines both already-applied remote permission changes, including the separate quota service-role grants; do not replay either remote entry. |
| `202612030002_prc_tos.sql` | `20261202194624 phase75_prc_tos_corrected` | Preserve the local filename; the latest supplied comparison identified two policy expressions corrected locally in the Phase 11 reconciliation addendum below. |

Historical catalog comparison confirmed the eight TOS tables and RLS, 56 TOS-related columns including the additions to existing tables, the reference/mapping/allocation policies and role grants, and the TOS validation/assignment functions and triggers. The rollback-only 16-assertion SQL harness and all database-backed TOS Playwright tests passed at that time. The later normalized text comparison identified two policy-expression differences in the local source; their references have now been qualified to match the supplied deployed definitions. No SQL replay is needed.

The remote ledger already contains the correct seven applied entries. No remote `supabase migration repair` command is proposed. Preserve all existing local migration filenames and defer migration-history reconciliation, including how to represent the combined quota-permission migration, until deployment preparation. Automated `supabase db push` is prohibited until that reconciliation is complete and approved. Do not reapply SQL or reset either database.

## Validation

Fast checks:

```powershell
npx vitest run tests/unit/tos-allocation.test.ts tests/unit/tos-fingerprints.test.ts tests/unit/database-security.test.ts tests/unit/phase7-mock-provider.test.ts
```

The schema-gated Playwright tests in `tests/integration/e2e/tos.spec.ts` exercise published reference data, owner-isolated material mappings, blueprint-pinned allocations, weighted mock generation, source coverage, and duplicate-generation rejection. The SQL assertions in `tests/integration/phase75-postgres.sql` use a rollback-only transaction and must run only in the isolated test database. Do not send live requests to external AI providers.

## Validation Results

Validated 3 Dec 2026 against CrimPrep-AI-Testing (`wuotozejmcgnqclsdufx`) with `AI_ENABLED=false` and deterministic test mocks only:

- The 16 rollback-only SQL assertions passed; all 23 of 23 public tables have RLS enabled.
- The active PRC LEC blueprint contains six official subject areas totaling 100%. Authenticated source visibility, protected answer access, owner mapping isolation, and reference-table write restrictions passed.
- All five TOS Playwright tests passed. A generated 10-question review matched the independent weighted 7-objective/3-essay allocation, persisted allocation rows, blueprint version, and per-area mapped source chunks. Missing coverage and repeated-generation attempts were rejected without creating extra sessions.
- The complete Phase 7/7.5 Playwright suite passed 10 tests; the failure and timeout mock cases were separately run and passed. Two scenario-specific cases are skipped in the default success run.
- Custom Review passed its quiz, essay, mixed, PDF-only, text-only, and combined-source flows, plus upload failure, invalid coverage, quota exhaustion, protected-answer, and cross-owner checks.
- Unit tests passed 88/88; typecheck, lint, production build, and `npm audit` passed with zero vulnerabilities. Concurrent quota, provider-attempt accounting, settlement, and expiry tests passed.
- Synthetic SQL/E2E fixtures and temporary quota users were cleaned up; read-only counts found zero remaining test subjects, materials, sessions, or quota users.

No live provider calls were made. No production project was accessed or changed. Phase 8 is recorded separately as remote `20261203044002`; see [Phase 8 assessment engine](./PHASE8_ASSESSMENT_ENGINE.md). Detailed PRC competency verification is a **pending enhancement** until official source documents are verified; no competency descriptions or subtopic allocations are fabricated.

### Phase 11 local-source reconciliation addendum

The supplied comparison reports two policy-definition differences in this migration. The local expressions now explicitly qualify the correlated outer columns as `exam_source_references.id` and `user_material_tos_mappings.blueprint_subject_id`; the matching regression safeguards are in `tests/unit/database-security.test.ts`. These are local source corrections only. The already-applied Testing migration was not re-executed, and no database was accessed during this reconciliation.
