# Phase 12.6C local database reconciliation

Status: **NO-GO for migration-history repair.** This report records the local reference replay and differences; it does not authorize correction or history changes. The earlier Phase 11, regulatory, academic and release blockers remain open.

## Reference construction and limits

The disposable database `codex_phase126c_reference` was created from PostgreSQL `template0` inside the existing healthy `supabase_db_crimprep-p11-20880fed9979` container, whose database port is 56002. It is a separate PostgreSQL database in the same cluster, not another Supabase stack. Auth and Storage **schema only** were extracted from the existing local platform as compatible prerequisites; no application public schema or data was cloned. The application-specific Auth trigger and all eight application Storage policies were removed from that prerequisite restore and recreated only through repository migrations. At initialization it had zero Auth users, zero Storage objects, zero buckets and zero public relations. Only repository migrations and the repository Phase 11 event-trigger bootstrap were applied; migration seed data is public curriculum/regulatory configuration. It contained no user rows, private notes, images or credentials. Default `supabase_admin` privileges and Storage CRUD grants were reproduced in the reference as platform prerequisites after migration replay; all 77 public tables were owned by postgres, so these late default privileges did not affect application objects. After replay, database CONNECT was revoked from PUBLIC and verified denied for anon, authenticated, authenticator and service_role. Shared cluster roles existed beforehand and were not modified. The reference platform schema comes from the local installation, so this is not an independent verification of Supabase's own platform schema or a new full-stack Supabase deployment.

The repository Phase 11 bootstrap and all **14/14** migrations through `20261204065449` succeeded in order. At that reconstructed checkpoint there were 42 public tables, all 42 with RLS, 33 public functions, zero Auth users, and the expected private 20 MiB PDF bucket. All **23/23** subsequent repository migrations then succeeded in order, with one transaction per file. This is a clean SQL replay and a simulated upgrade from a reconstructed Phase 11 checkpoint in the same reference database. It is not evidence that instance A itself was upgraded from a pristine Phase 11 state, nor a CLI-managed fresh installation of a complete Supabase stack. The reference migration ledger was not used to repair or modify instance A.

## Catalog comparison

Final reference versus instance A: 77 public tables in each; all 77 have matching RLS/force-RLS settings. Reference has 798 application columns, instance A 808: one reference column is missing on A and 11 additional columns exist on A. Of the 510 reference constraints all match; A has two additional constraints. All 179 indexes match. All 44 public function definitions match after CRLF/LF normalization, including security and configuration fields; all 20 compared application/Auth triggers and all 92 public/application Storage policies match. All 842 direct public-relation ACL entries and 82 direct public-function ACL entries match. The compared 231 effective table-role permission combinations, 132 function-role permissions and shared-column permissions match. After completing reference platform prerequisites, all 60 default-ACL entries and the six Storage objects/buckets role-CRUD combinations match. Application event trigger `ensure_rls` matches. Auth/Storage platform object internals were prerequisites copied schema-only and are not an independent platform-schema comparison.

Instance A lacks `public.smart_note_processing_jobs.processed_storage_path text`. The reference has it nullable with no default, associated index or constraint. Effective column SELECT/UPDATE belongs to authenticated under existing owner RLS; anon and service_role lack SELECT. The later OCR migration adds `processed_storage_path` to **smart_note_pages**, a different table; no later repository migration drops the processing-job column. Application code references the pages column, not the missing jobs column. Proposed additive correction, **not applied**:

```sql
alter table public.smart_note_processing_jobs
  add column if not exists processed_storage_path text;
```

Instance A also has these 11 additional columns, with no counterpart in the replay, and they must be preserved: `smart_note_pages.crop_height`, `crop_width`, `crop_x`, `crop_y`, `ocr_raw_text`, `ocr_status`, `ocr_uncertain_terms`, `rotation_degrees`; `smart_note_processing_jobs.provider_status`; `smart_notes.external_processing_consent`, `external_processing_consent_at`. Its two additional constraints are `smart_note_pages_ocr_status_check` and `smart_note_pages_rotation_degrees_check`. Their provenance and intended retention need review; no removal is proposed.

## Curriculum and regulatory data

Blueprint (1), subjects (6), coverage areas (37), modules (114), competencies (74), academic references (28), regulatory references (15), Bloom levels (6), PQF domains (6), PQF references (4), rating policy (1), six rating weights, 15 blueprint-source links, 112 competency-source links and 222 competency-PQF links match under natural keys and normalized non-temporal fields. Reference has 114 lessons/536 knowledge checks; instance A has 126/608. The 12 additional instance-A lessons are CLJ chapter/lesson records. For the 114 common lesson keys, 32 differ only in `source_version` (18 CLJ and 14 Criminology); content hashes match when version and volatile timestamps are excluded. Revision keys differ: 32 reference revision keys are absent on A and A has 44 extra revision keys. Competency-lesson mappings are 228 versus 252; objective mappings 456 versus 504; knowledge-check mappings 536 versus 608, with revision-key differences. Lesson references are 948 versus 1,056; all reference keys match and A has 108 extras. Lesson-source mappings have 61 reference rows in 55 distinct groups versus 135 instance rows in 67 groups: 12 groups are extra and 31 common groups have higher multiplicity. These may reflect earlier direct/repeated execution or intentional edits; provenance was not established. Do not delete extra lessons, mappings, revisions or recreate missing historic revisions without a separately reviewed data plan.

## Per-migration matrix

Every row below replayed successfully in the reference. `Matched` means the observed final effects and compared seed data matched after accounting for later migrations; it is not a claim that historical execution can be proven from a missing ledger. `Partial` identifies affected final data/schema differences requiring disposition. The full comparison cannot establish unrecorded historical events or independently validate the copied Supabase platform schema.

| Version | Final comparison | Evidence / qualification |
|---|---|---|
| 202612020001 | Recorded | Phase 11 ledger entry; replay passed; final objects compared after later migrations. |
| 202612020002 | Recorded | Phase 11 ledger entry; replay passed; final objects compared after later migrations. |
| 202612020003 | Recorded | Phase 11 ledger entry; replay passed; no reference users to backfill. |
| 202612020004 | Recorded | Phase 11 ledger entry; replay passed; final objects compared after later migrations. |
| 202612030001 | Recorded | Phase 11 ledger entry; replay passed; final grants compared. |
| 202612030002 | Recorded | Phase 11 ledger entry; replay passed; blueprint and source seed data match. |
| 202612030003 | Recorded | Phase 11 ledger entry; replay passed; later function definitions supersede it. |
| 202612040001 | Recorded | Phase 11 ledger entry; replay passed; final schema compared. |
| 202612040002 | Recorded | Phase 11 ledger entry; replay passed; final schema compared. |
| 202612040003 | Recorded | Phase 11 ledger entry; replay passed; review-materials bucket settings match. |
| 202612040004 | Recorded | Phase 11 ledger entry; replay passed; application event trigger and effective permissions match. |
| 202612040005 | Recorded | Phase 11 ledger entry; replay passed; final functions compared. |
| 20261204032015 | Recorded | Phase 11 ledger entry; replay passed; final direct/effective ACLs compared. |
| 20261204065449 | Recorded | Phase 11 ledger entry; replay passed against 42-table checkpoint; final ACLs compared. |
| 202612050001 | Partial | Core schema matches; subsequent lesson revision and lesson-source mapping differences affect seeded effects. |
| 202612050002 | Partial | Coverage/modules/reference data match; lesson-source mapping multiplicities and later lesson revisions differ. |
| 202612060001 | Matched | Lesson-source table/policy and module seed effects match in final comparison. |
| 202612060002 | Partial | CLJ lesson/revision results differ in version keys, with 12 extra CLJ lessons on A. |
| 202612060003 | Matched, superseded | Lesson-practice function was replaced by 202612060004; the final function and privileges match. |
| 202612060004 | Matched | Final lesson-practice and assessment-start function bodies and grants match. |
| 202612060005 | Partial | Criminology lesson content matches but 14 source-version/revision keys differ. |
| 202612060006 | Matched | LEA lesson/module/reference/revision results and final schema match in the compared sets. |
| 202612060007 | Matched | Correctional lesson/module/reference/revision results and final schema match in the compared sets. |
| 202612060008 | Matched | CDI lesson/module/reference/revision results and final schema match in the compared sets. |
| 202612060009 | Matched | Forensic lesson/module/reference/revision results and final schema match in the compared sets. |
| 202612060010 | Matched | Lesson-selection function body and grants match. |
| 202612070001 | Partial | Processing-job `processed_storage_path` missing; 11 additional Smart Notes columns and two checks exist on A. Storage policies/buckets match. |
| 202612070002 | Matched | Smart-note source table, constraints, policy and grants match. |
| 202612070003 | Matched | Eight OCR-related added columns and their compared definitions match; A retains additional fields. |
| 202612080001 | Partial | Schema, functions, competencies and source records match; lesson-to-competency mapping/revision populations differ. |
| 202612080002 | Partial | Regulatory records and 112 competency-source links match; lesson-to-competency mapping/revision populations differ. |
| 202612080003 | Partial | Bloom/PQF schema and reference seeds match; lesson objective and knowledge-check mapping/revision populations differ. |
| 202612090001 | Matched | Added columns and four indexes match in final schema. |
| 202612090002 | Matched | PQF record/domain schema, six domains and four reference records match. |
| 202612100001 | Matched | Flashcard tables, policies, indexes, grants and review strategy constraint match; no invalid strategy values were found. |
| 202612100002 | Matched, superseded | Rating tables, policy seed and six weights match; snapshot-attempt FK is intentionally superseded by 202612100003. |
| 202612100003 | Matched | Three guards, their triggers, permissions and the deferrable FK match. |

## Proposed reconciliation sequence and command

Individually matched, unrecorded **candidate** versions in ascending order are:

```text
202612060001 202612060003 202612060004 202612060006 202612060007
202612060008 202612060009 202612060010 202612070002 202612070003
202612090001 202612090002 202612100001 202612100002 202612100003
```

The eight partial versions are `202612050001`, `202612050002`, `202612060002`, `202612060005`, `202612070001`, `202612080001`, `202612080002`, `202612080003`. **No sequence is currently recommended for execution**: recording the 15 candidates alone would leave earlier gaps, and marking the partial versions without deciding the data differences would misrepresent the reconciliation. The following is the exact sanitized CLI shape for the candidate subset, shown for review only; it is **not a request to execute or an approved final list**:

```powershell
npx supabase migration repair 202612060001 202612060003 202612060004 202612060006 202612060007 202612060008 202612060009 202612060010 202612070002 202612070003 202612090001 202612090002 202612100001 202612100002 202612100003 --status applied --remote='postgresql://postgres:<REDACTED>@127.0.0.1:56002/postgres'
```

Installed CLI is 3.5.0; `migration repair --help` documents positional versions, `--status applied`, and explicit `--remote=<url>`. See [Supabase CLI reference](https://supabase.com/docs/reference/cli/supabase-migration-repair). Do not use the repository default local target, which is a different stack. Credentials must be supplied securely at execution and never written to Git or logs.

Before proposing an executable final list: verify instance A container/port and take a protected, access-restricted full backup outside Git; validate its archive manifest and restore in a separately authorized disposable environment. A possible local archive command, **not run**, is `docker exec -u postgres supabase_db_crimprep-p11-20880fed9979 pg_dump -U postgres -Fc -f /tmp/crimprep-before-reconciliation.dump postgres`; securely copy the archive outside the workspace, protect and verify it, and avoid overwriting existing backups. Backups can contain private records and credential hashes. Do not restore over instance A or reset it. Resolve whether to adopt, explain or safely reconcile the extra curriculum/revision/mapping records and extra Smart Notes fields; independently review the additive missing-column SQL. Present the complete corrected ordered version list and exact commands for separate user approval. Apply only approved non-destructive correction(s), then repair only the approved history against the verified 56002 target. A separate incident-specific approval is required for any restore or destructive recovery.

After approved correction/repair, query `supabase_migrations.schema_migrations` ordered by `version`; the expected ledger for the present 37 repository files is the original 14 versions plus the approved 23 Phase 12 versions, with no gaps or extras, unless an additional correction migration is introduced. Recheck `information_schema.columns` for the jobs column; compare public tables, columns, defaults, constraints, indexes, functions, triggers, policies and ACLs; compare all curriculum natural keys, version/mapping decisions and bucket configuration; rerun focused rating/security checks and confirm no owner records were changed. Preserve the backup until verified recovery is no longer needed.

## Cleanup and outstanding decisions

Reference cleanup is recorded below after the database is removed. Instance A was not reset; no instance-A schema correction, persistent user data change or migration-history repair was made during this investigation. Functional Phase 12.6B acceptance remains as previously documented. Full platform independence, exact historical provenance and approval of the final reconciliation list remain unresolved.

Reference cleanup completed: the exact disposable database was confirmed owned by postgres with zero active connections, then dropped. A subsequent catalog query found zero databases with that name. Instance A still had 14 migration-history entries and 126 lessons; no rating-test synthetic accounts remained.

Final repository checks for this investigation: ESLint passed; 207/207 Vitest tests passed; production build and subsequent TypeScript check passed; public Playwright smoke passed 7/7. Phase 12.6B authenticated acceptance was accepted by the user and not repeated. Instance A's 77 public tables and 44 public functions are owned by postgres; all observed public relation ACL grantors are postgres. No migration-history changes or instance-A corrections were made.

Phase 12.6D disposition: the user selected 114 distinct lessons on clean installations while preserving all 126 on instance A. The 12 extra lesson rows are content-identical legacy placements with existing revision and competency/cognitive links; source-version and exact duplicate mapping multiplicities remain preserved historical divergences. The tested additive Smart Notes correction and the proposed 23-version history-adoption sequence are documented in [Phase 12.6D reconciliation](./PHASE12_6D_CANONICAL_DATABASE_RECONCILIATION.md). The disposable reference was removed. No correction or history repair has been applied to instance A.
