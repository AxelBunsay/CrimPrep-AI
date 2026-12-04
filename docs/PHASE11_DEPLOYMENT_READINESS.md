# Phase 11 — Production Deployment Preparation

- **Prepared:** 4 December 2026
- **Status:** Preparation only — **NOT READY for production deployment**
- **Branch/baseline:** `development` at `3a2c481` (`feat(phase-10): complete security hardening and quality assurance`)
- **Scope:** Deployment preparation and disposable local fresh-install validation. The final synchronization adds a 14th official local migration, applied only to a disposable local Supabase database. Testing's matching migration was already applied before this task and was not reapplied; Production was not accessed or modified.

## Executive summary

Phase 10's reported application regression baseline is **134/134 unit tests**, passing lint/typecheck/build, zero npm audit findings, 25 Phase 7–9 E2E passes with two gated skips, and separate passing failure/timeout and public smoke scenarios. The latest supplied Testing evidence is 42/42 public tables with RLS, Security Advisor 0 errors, 1 Free Plan leaked-password warning, and 3 intentional protected-table informational findings. These results are historical/user-supplied evidence, not tests or database observations repeated for Phase 11.

The supplied baseline comparison reported 8/11 local migration files matching remote SQL after whitespace normalization, with the extra remote Phase 7 quota grant already represented locally. It reported 25/32 application function bodies matching (all 32 functions exist remotely), seven body differences, and two policy-definition differences. The four Phase 7 function terminators and two Phase 7.5 policy expressions have since been corrected locally. The supplied Phase 8 function reference was reconciled into local migration `202612040005_phase8_function_reconciliation.sql`, mapped to the owner-reported Testing migration `20261203181041 — phase8_function_reconciliation`. The final local sequence now contains 14 official migrations. The owner reports its service-role reconciliation counterpart (`20261204064939`) was already applied to Testing before this task; no Testing migration was reapplied or queried in this run. No aggregate post-correction local-to-Testing schema parity count is asserted.

This report is a deployment preparation artifact, not a production approval. The project owner supplied an independent local-to-Testing migration/function/policy comparison. At task start, the 11 SQL files in `Phase11_Migration_Review.zip` were byte-identical to the local migration files; the requested four Phase 7 and two Phase 7.5 source corrections were then applied locally. This run used only the disposable local Supabase stack; it made no connection to Testing or production. No complete Testing physical-schema snapshot was supplied, so full schema equivalence remains unestablished.

## Evidence boundary and verified baseline

| Item | Evidence/status |
|---|---|
| Initial code baseline | Repository was on `development` at commit `3a2c481` during the original deployment-preparation task. This later reconciliation adds local SQL, test, and documentation changes; no commit was created. |
| AI setting | A local environment check confirmed `AI_ENABLED=false` without printing credential values. |
| Testing target and AI | A preflight resolved the E2E target to `wuotozejmcgnqclsdufx` and confirmed `AI_ENABLED=false`. Both browser suites ran only against this project with deterministic mock generation; no external provider request was made. Credentials were not printed. |
| CLI/deployment scaffolding | Supabase CLI, `supabase/config.toml`, `vercel.json`, `.nvmrc`, `.node-version`, Docker files, and GitHub workflow files were not present. No Vercel CLI was found. |
| Runtime observed locally | Node.js `v26.9.0`, npm `11.19.1`; these are local values, not pinned production requirements. `package.json` has no `engines` declaration. |
| Testing migration ledger/schema | Migration mappings and remote application/function results are owner-reported. Historical gated Phase 8/9 browser suites used the authorized Testing project. No Testing connection or query was made in this fresh-install run; the disposable local catalog was inspected and five rollback-only PostgreSQL scripts passed. No full local-to-Testing schema comparison was possible. |
| Production | No production URL, configuration, migration, or database was accessed or changed. |

## Local-to-Testing migration mapping

This is the current local mapping: **14 local migration files map to 15 reported Testing ledger entries** because the local Phase 7 permissions file combines two remote migrations. The new service-role reconciliation has a separate local identity and maps to the already-applied Testing migration `20261204064939`. Remote versions and names are owner-reported; this run does not query or modify Testing.

| Local execution order / file | Reported Testing version and name | Evidence and reconciliation note |
|---|---|---|
| `202612020001_profiles.sql` | `20261202145312 profiles` | Historical read-only ledger mapping in [Phase 7.5 documentation](./PHASE75_PRC_TOS.md). |
| `202612020002_review_workspace.sql` | `20261202145323 review_workspace` | Historical read-only ledger mapping in [Phase 7.5 documentation](./PHASE75_PRC_TOS.md). Creates the private `review-materials` bucket and owner-path policies required by later migrations. |
| `202612020003_profiles_backfill.sql` | `20261202145331 profiles_backfill` | Historical read-only ledger mapping in [Phase 7.5 documentation](./PHASE75_PRC_TOS.md). |
| `202612020004_ai_generation.sql` | `20261202161137 phase7_ai_generation_corrected` | Historical ledger mapping. Four invalid outer function terminators were corrected locally to `END;`, as requested based on the supplied normalized fingerprints; do not reapply the recorded migration. |
| `202612030001_phase7_permissions.sql` | `20261202173449 phase7_test_quota_service_role_grants` **and** `20261202175013 phase7_permissions` | Historical read-only ledger mapping. This is a one-to-many mapping; do not infer a 1:1 migration ledger entry from the local filename or rewrite history. |
| `202612030002_prc_tos.sql` | `20261202194624 phase75_prc_tos_corrected` | Historical mapping. Two policy references were qualified locally as requested by the supplied comparison; see [Phase 7.5 documentation](./PHASE75_PRC_TOS.md). |
| `202612030003_phase8_assessment_engine.sql` | `20261203044002 phase8_assessment_engine_corrected` | User-reported mapping for the Phase 8 baseline. The three function bodies are reconciled by the later incremental mapping below. |
| `202612040001_phase9_adaptive_learning.sql` | `20261203101720 phase9_adaptive_learning` | User-reported independent verification in [Phase 9 documentation](./PHASE9_ADAPTIVE_LEARNING.md); the latest supplied comparison also reports Phase 9 fingerprints match. The local original file remains documented as 445 lines with SHA-256 `C1154648A56FD88DE43F0AA3654BC3577A5AB07316E71261D57441DCB3A62F4C`. |
| `202612040002_phase9_incremental_completion.sql` | `20261203114423` | User-reported application and behavioral verification in [Phase 9 documentation](./PHASE9_ADAPTIVE_LEARNING.md). |
| `202612040003_phase10_storage_limits.sql` | `20261203153735` | User-reported application and Storage verification in [Phase 10 documentation](./PHASE10_SYSTEM_TESTING.md). |
| `202612040004_phase10_rls_auto_enable_grants.sql` | `20261203153738` | User-reported application and trigger verification in [Phase 10 documentation](./PHASE10_SYSTEM_TESTING.md). |
| `202612040005_phase8_function_reconciliation.sql` | `20261203181041 phase8_function_reconciliation` | Owner-reported Testing application/function-body verification; local migration 12 in both the prior 13-file and current 14-file fresh installs. See the [Phase 8 reconciliation record](./PHASE11_PHASE8_RECONCILIATION_PROPOSAL.md). |
| `20261204032015_phase11_authenticated_privilege_hardening.sql` | `20261204031609 phase11_authenticated_privilege_hardening` | Owner-reported Testing application and 1,008 table / 4,908 column effective-privilege verification; local migration 13 in both the prior 13-file and current 14-file fresh installs. No Testing reapplication was performed. |
| `20261204065449_phase11_service_role_least_privilege_reconciliation.sql` | `20261204064939 phase11_service_role_least_privilege_reconciliation` | Local version created by `supabase migration new`; its SQL body matches the reviewed proposal after a comment-only header change. The owner reports the Testing migration was applied and verified before this task; it was not reapplied. |

### Known differences and inconsistencies

1. **Ledger history is not filename-equivalent.** The 14 local files correspond to 15 owner-reported Testing ledger rows because local Phase 7 permissions combine two remote entries. Local timestamps and remote versions differ; the privilege-hardening and service-role reconciliation migrations map respectively to `20261204031609` and `20261204064939`. A tool that assumes local filename versions equal remote ledger versions could replay applied work or create a misleading history. Do not run `db push`, migration repair, or a filename rename to paper over this.
2. **Supplied normalized comparison results.** The original comparison reported 8/11 local migration files matching remote SQL after whitespace normalization; the extra remote Phase 7 quota grant is already present in the local permissions migration. All 32 application functions exist remotely, with 25/32 bodies matching and seven differing. The four Phase 7 endings and two Phase 7.5 policy expressions have since been corrected locally. The owner supplied and applied a Phase 8 reconciliation for the remaining three functions and reported function-body verification; no aggregate post-correction parity count was independently established here. The owner also reports two differing policy definitions and matching Phase 9/10 fingerprints.
3. **Phase 8 behavior must not be discarded for checksum parity.** A temporary owner-supplied reference included the deployed function definitions. Local normalization follows the deployed order; response saving retains stricter local array bounds while checking the answer key before writes and removing stale scores for unanswered responses; essay evaluation preserves attempt locking and serialized summary refresh. The synchronized local migration is now `supabase/migrations/202612040005_phase8_function_reconciliation.sql`; it is not to be replayed against the already-migrated Testing project. See the [reconciliation record](./PHASE11_PHASE8_RECONCILIATION_PROPOSAL.md).
4. **Physical Testing schema equivalence remains unestablished.** The supplied comparison covers normalized migration SQL, function bodies, and two policy definitions, not a complete current Testing schema snapshot. The local disposable database now has 42/42 application tables with RLS, 259 validated constraints, 41 public policies, 33 public functions, protected-table ordinary-role denial, and private PDF-only Storage at 20 MiB. These local observations are not evidence of full Testing parity.
5. **Migration-status documentation was stale.** The database schema, security, setup, Phase 8, and Phase 10 documents now distinguish recorded Testing mappings from local-source status and do not instruct operators to reapply existing migrations.
6. **This fresh-install run was local-only.** No Testing or production database access, remote migration, provider call, or direct schema comparison occurred.

Owner-reported Testing baseline for future comparison: **42/42 public tables have RLS enabled**; three protected answer/quota tables intentionally have no user-facing policies; `review-materials` is private, PDF-only, and limited to 20 MiB; direct `PUBLIC`, `anon`, and `authenticated` execution on `public.rls_auto_enable()` is revoked while its event trigger remains active. The current local catalog reproduces these listed counts/settings, but the function body was supplied only as a temporary local compatibility bootstrap and is not verified to match Testing.

## Fresh-database installation validation procedure

This procedure was executed against a disposable local Supabase environment with the required `auth`, `storage`, `service_role`, `anon`, `authenticated`, and PostgreSQL facilities. `AI_ENABLED=false` was confirmed and the environment was isolated from Testing and production. The current local sequence contains 14 migration files; the owner-reported Testing ledger has 15 entries because of the one-to-many Phase 7 mapping. Local test fixtures in the latest run were synthetic and rolled back.

1. Record the disposable environment's PostgreSQL/Supabase component versions and confirm `review-materials` does not already contain user data. For this run Docker Desktop/WSL 2 and the cached Supabase CLI 3.5.0 were available; no reinstall or global PATH change was made.
2. Start from an empty application schema and apply the **local files** one at a time in this exact lexical order, stopping on any SQL error:
   1. `202612020001_profiles.sql`
   2. `202612020002_review_workspace.sql`
   3. `202612020003_profiles_backfill.sql`
   4. `202612020004_ai_generation.sql`
   5. `202612030001_phase7_permissions.sql`
   6. `202612030002_prc_tos.sql`
   7. `202612030003_phase8_assessment_engine.sql`
   8. `202612040001_phase9_adaptive_learning.sql`
   9. `202612040002_phase9_incremental_completion.sql`
   10. `202612040003_phase10_storage_limits.sql`
   11. `202612040004_phase10_rls_auto_enable_grants.sql`
   12. `202612040005_phase8_function_reconciliation.sql`
   13. `20261204032015_phase11_authenticated_privilege_hardening.sql`
   14. `20261204065449_phase11_service_role_least_privilege_reconciliation.sql`
3. Record the local migration ledger and checksums. Compare the resulting schema to the documented Testing mapping: tables/columns/constraints/indexes, function signatures and bodies, ownership/search paths, grants, RLS policies, triggers, Storage bucket settings, and Auth-related objects. Report differences; never infer equality from a passing application test.
4. Run the applicable rollback-only SQL harnesses after installation. The Phase 7, Phase 7.5, Phase 8, Phase 9, and Phase 9 incremental harnesses passed against the final local schema in this run. Do not run `tests/integration/phase10-security-postgres.sql` against the final state: its preconditions expect pre-Phase-10 grants and unset bucket limits. Verify the final Phase 10 state through catalog assertions and an automatic-RLS probe instead.
5. Verify the fresh ledger has the intended number/order of local entries and document how the local merged Phase 7 migration relates to the two remote entries. Verify private storage ownership, 20 MiB/PDF-only limits, 42-table RLS baseline (or explain any intentional schema count difference), protected-table denial, and the active automatic-RLS trigger.
6. Run browser/user acceptance only against this disposable project after test accounts and synthetic fixtures are provisioned. The existing exact-Testing mock gate remains unchanged; a separate Phase 11 local gate accepts only `http://127.0.0.1:56001`, requires explicit local enablement, and requires `AI_ENABLED=false`. The local browser suite uses the disposable project's credentials only.
7. Preserve the disposable run output, SQL checks, schema snapshot, and cleanup evidence. Do not run any of this against production.

### Initial preflight (historical; superseded by completed run below)

The initial preflight occurred before Docker Desktop and WSL 2 were available. Its tool blockers and “not run” results below are historical and are superseded by the completed local run in the next section. Supabase CLI 3.5.0 was invoked through npm's external cache; no package manifest or lockfile changed, no cloud project was created or linked.

| Prerequisite | Observed result |
|---|---|
| Supabase CLI | Initially absent. After approval, Supabase CLI **3.5.0** was invoked through `npx` in npm's external cache; no project dependency was added. |
| Local Supabase config | Initially absent. After approval, `supabase init --agent no` created local-only `supabase/config.jsonc`; no cloud project was created or linked. |
| Docker CLI / Docker Desktop | `docker` not found; common Docker Desktop executable paths absent; no Docker service was registered. |
| WSL 2 | Not installed. Windows 11 Home reports virtualization available, but this session is not running as Administrator. |
| PostgreSQL client/server | `psql`, `pg_ctl`, and `postgres` not found; common PostgreSQL install path absent; no PostgreSQL service was registered. A container-provided `psql` could be used after the isolated stack is available. |
| Migration execution and SQL assertions | **Not run.** No disposable local database could be provisioned without the missing tools. |
| Fresh schema and 42-table RLS result | **Not verified.** No local catalog was available to inspect. |
| Testing schema comparison | **Not run.** The owner-reported Testing mappings/results remain the baseline; no current Testing catalog snapshot was obtained. |

The original pre-Phase-11 static inspection confirmed 12 SQL files; the final official sequence has 14. Its dependency chain includes the Phase 8 function reconciliation, the authenticated privilege hardening, and the final service-role reconciliation after the application tables and functions exist. Phase 10 Storage limits require the `review-materials` bucket created by the workspace migration.

**Additional fresh-install prerequisite found during initial preflight:** none of the 14 official migration files defines `public.rls_auto_enable()` or creates the `ensure_rls` event trigger. The Phase 10 grants migration only revokes EXECUTE from that function, and the Phase 10 SQL assertion expects the function and active trigger to exist before it runs. The guarded compatibility bootstrap is invoked reproducibly by the local initializer and has passed a fresh disposable run with five creation probes. It remains outside the official migration set and still requires independent design review before broader adoption.

**Initial preflight verdict: BLOCKED.** This result was accurate before Docker Desktop and WSL 2 became available. The fresh-install execution and current blockers are recorded below.

### Initial 12-migration fresh-install run (historical; superseded below)

The local Supabase CLI 3.5.0 stack was verified to use loopback API/DB endpoints. After the approved local-only compatibility bootstrap was installed, the first 12 official local migrations were applied successfully in lexical order. This earlier result is retained as history and is superseded by the completed 13-migration run below. No migration was run against Testing or production, and no package was installed.

| Validation | Actual local result |
|---|---|
| Migration sequence | **12/12 applied**; versions recorded locally from `202612020001` through `202612040005`, in the intended order. |
| Application tables / RLS | **42/42** expected public application tables present and RLS-enabled. No missing or extra table was observed in the expected application set. |
| Constraints / policies | **259** public constraints, **0 unvalidated**; **41** public RLS policies. |
| RPC catalog | **33** public functions, **26** SECURITY DEFINER. |
| Protected data | Zero anon/authenticated table grants and zero anon/authenticated column grants on `ai_quota_config`, `assessment_attempt_answer_keys`, and `generated_question_answers`. |
| Storage | `review-materials` is private, PDF-only, limited to **20 MiB**; four owner Storage policies present. |
| PRC integrity | **1** active blueprint; **6** subjects totaling **100.00%**; **4** source links and **0** orphan links. |
| Automatic RLS activation | A rollback-only public-table probe returned `relrowsecurity=true`. `ensure_rls` is enabled and owned by `postgres`; its SECURITY DEFINER function has `search_path=pg_catalog`, with no EXECUTE privilege for PUBLIC, anon, or authenticated. Probe table was rolled back/dropped. |
| Test fixtures | Two synthetic owners were provisioned through local Auth Admin only when absent, then only newly created accounts were deleted. Final residual count for those exact emails: **0**. |
| External services | `AI_ENABLED=false`; no provider calls, Testing connection, or production access. |

Five rollback-only SQL scripts passed with **102 assertions/checks**: Phase 7 (33), Phase 7.5 (16), Phase 8 (16), Phase 9 (19), and Phase 9 incremental (18). The Phase 10 SQL harness was intentionally not run because it expects pre-Phase-10 grants and Storage settings; final Phase 10 state was checked directly in the local catalog instead. The Phase 8 script validates schema, scoring, normalization, answer-key grants, and timer boundaries; it is not a full end-to-end replay of every reconciled save/evaluation RPC. Historical Testing-project Playwright results are documented separately and were not repeated against local Supabase.

Repository checks also passed in this run: ESLint, TypeScript typecheck, **139/139 unit tests across 17 files**, and production build. Playwright was not rerun because the configured suites target the Testing project and this continuation authorized a local-only database run; no cloud writes were made.

Two integration-harness defects were corrected before the successful rerun: the Phase 7 source-contract assertion had reversed logic and a missing closing parenthesis; the Phase 8 Unicode expectation depended on a non-ASCII SQL literal passed through Windows PowerShell, so it now uses a PostgreSQL Unicode escape. These fixes did not change database behavior.

#### Fresh-install limitations and schema comparison

- The local Supabase platform baseline did **not** provide `public.rls_auto_enable()` or `ensure_rls`. To apply the grants migration, the approved temporary compatibility function/trigger was installed only in the disposable local database before the migrations. Its catalog attributes and RLS behavior were verified, but its body is not verified to match Testing and it is not included in the 13 official migrations. Therefore, the installation is **not reproducible from the 13 migration files alone** without the separately reviewed platform bootstrap prerequisite.
- The PRC TOS migration's local RLS enablement ordering was changed to satisfy PostgreSQL deferred-trigger behavior during clean installation. The same tables/policies remain; migration execution succeeded with the corrected order.
- The generated local Supabase config emits a warning because `./seed.sql` is configured but absent. It did not prevent migration application or tests; reconcile the local seed setting before treating this config as a reusable standard.
- A complete Testing schema snapshot was unavailable and no Testing database connection was made. Therefore, exact column/index/function/policy/trigger/Storage parity cannot be claimed. At the time of this historical section, the ledgers were 13 local vs 14 reported Testing entries; the current mapping is 14 local to 15 reported Testing entries because local Phase 7 combines two remote records. The manually installed local bootstrap prerequisite remains a separate known local/platform boundary.

**Historical fresh-install verdict: PASS for the disposable local procedure when the separately reviewed bootstrap is applied before the official migrations. At that time, the 12 migration files alone remained non-self-contained because the platform RLS function/event trigger was not defined in them.** Full local-to-Testing schema parity remains unverified. The current result is below.

### Fresh-install blocker resolution proposal and comparison package

The proposed resolution is a **standalone, guarded local bootstrap**, not a new numbered migration: [rls-auto-enable-bootstrap.proposed.sql](./phase11/rls-auto-enable-bootstrap.proposed.sql). It deliberately fails before creating anything if either `public.rls_auto_enable()` or `ensure_rls` already exists. It uses `CREATE FUNCTION` (never `CREATE OR REPLACE`), fixes `search_path=pg_catalog`, sets ownership to `postgres`, revokes execution from PUBLIC/anon/authenticated, explicitly grants the trusted `service_role`, and creates the `ddl_command_end` event trigger for `CREATE TABLE`, `CREATE TABLE AS`, and `SELECT INTO`. Its function checks the actual relation catalog and enables RLS on public ordinary and partitioned tables only. Postconditions verify ownership, SECURITY DEFINER, search path, event binding/enabled status, and grants. The revised proposal was executed only through the guarded initializer in a disposable local stack; it was not run against Testing or production.

This keeps cloud-managed objects untouched: it is outside `supabase/migrations`, has no drop/replace path, and refuses partial or pre-existing installations rather than overwriting them. A clean local installation can use it only after independent review and before applying the official migrations. If the clean environment already contains either object, stop and inspect the platform-provided implementation instead of running this bootstrap. Do not apply it to Testing or production. The proposal does not claim that a locally supplied function body is byte-for-byte equivalent to the Testing platform function.

The read-only comparison package is [schema-comparison-package.md](./phase11/schema-comparison-package.md), with exporter [schema-snapshot.sql](./phase11/schema-snapshot.sql), local-only catalog capture [local-schema-snapshot.json](./phase11/local-schema-snapshot.json), and ordered source checksum manifest [local-migrations.sha256](./phase11/local-migrations.sha256). It captures table/column ACLs and effective anon/authenticated/service_role privileges, application triggers on `auth.users`, relevant role memberships/default ACLs, and application-related extension dependencies in addition to schema/function/Storage sections. The refreshed local capture contains 42 tables (42 RLS-enabled), 409 columns, 259 constraints, 105 indexes, 45 policies, 33 public functions, 22 table triggers, 1 application-related Auth trigger, 7 event triggers, 16 relevant memberships, 12 default-privilege entries, 5 extensions, one Storage bucket, and 14 local ledger entries. No Testing snapshot is included; no Testing connection was made.

The end-to-end local procedure is [init-local-supabase.ps1](../scripts/phase11/init-local-supabase.ps1). It verifies branch, `AI_ENABLED=false`, exact coverage and hashes for all 14 migration files, and the Docker Desktop Linux engine; copies config and the first 12 migrations into a unique temporary work directory; disables migrations only in that copy; creates a loopback-only stack on a free port block; requires an absent/empty ledger and an empty public schema; applies the reviewed bootstrap; enables migrations in the copy; applies the 12 base migrations with local-default `supabase migration up`; runs the privilege SQL assertions inside rollback-only tests; then applies the authenticated hardening migration as entry 13 and service-role reconciliation as entry 14. It reruns relevant regressions, exercises five RLS creation paths, and captures the read-only schema snapshot. No `--remote` or experimental `--stack` flag is used. It requires explicit `-ApproveBootstrap`. The completed final local run is recorded below.

The 12 original migration files continue to match their prior manifest entries; the current [14-entry manifest](./phase11/local-migrations.sha256) covers all official files, including authenticated hardening and service-role reconciliation. The normalized full-definition SHA-256 values for the three assessment functions are identical between `202612030003_phase8_assessment_engine.sql` and `202612040005_phase8_function_reconciliation.sql`: `normalize_assessment_text` `bec31fe57b65d97a6cf160f5e4c128f5d6e2e11b34c4ae4695da3beeb746c698`; `save_assessment_response` `95b5513c716c70317373efa4baaacd64252a4cfaa39c5a0f9fccb56069c1e970`; and `save_assessment_essay_evaluation` `7e498f8052327d5b47479081eb9eabbbce034bf38c2f46a7c92afad6f150bdae`. The Phase 8 reconciliation full-file checksum is historical. The new service-role migration's full-file SHA-256 is `5f4379412fad28805480c6e5cdbdcfd7eb214c0171a4752c6fa0432162c65951`; its SQL body matches the reviewed proposal after a comment-only header change. Remote Testing function/body parity is owner-reported and was not queried in this run.

### Review of PRC TOS migration and PostgreSQL test changes

The recent changes to [202612030002_prc_tos.sql](../supabase/migrations/202612030002_prc_tos.sql) are limited to:

1. **RLS enablement order:** the six already-created PRC reference/blueprint tables now enable RLS before deferred constraint-trigger setup and seed writes. Clean local PostgreSQL testing had failed when `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` ran with pending deferred trigger events. The two mapping/allocation tables are created later, so their RLS statements remain after those tables exist. This changes ordering, not which tables are protected or the policy definitions.
2. **Published source policy qualification:** `link.source_reference_id = exam_source_references.id` explicitly compares the link to the outer source row. The former unqualified `id` could bind to the inner `link` relation, making the policy predicate incorrect/ambiguous rather than reliably restricting published sources to linked rows.
3. **Material mapping competency validation:** `c.blueprint_subject_id = user_material_tos_mappings.blueprint_subject_id` explicitly compares the competency's subject to the outer mapping's selected subject. The former unqualified name could bind to the inner competency row, failing to enforce the intended relationship.

The PostgreSQL test corrections in [phase7-postgres.sql](../tests/integration/phase7-postgres.sql) restore existing checks, not weaken them: the direct-ready-transition check now asserts the exact `if p_status = 'ready' then return false; end if;` guard (the previous `LIKE ... = false` asserted the opposite), and a missing closing parenthesis is restored so both expected reservation markers are tested as one assertion. The corrected Phase 7 harness was rerun against the disposable local database in this blocker-resolution task: **33/33 passed**. In [phase8-postgres.sql](../tests/integration/phase8-postgres.sql), three focused checks cover whitespace collapse/trim, Unicode NFKC plus decomposed-accent normalization, and NULL/empty/whitespace-only normalization. The expected Unicode result uses PostgreSQL's Unicode escape to avoid shell/code-page corruption; the tested value and expected NFC character are semantically unchanged. The other four applicable harnesses passed previously in the fresh-install run: Phase 7.5 (16), Phase 8 (16), Phase 9 (19), and Phase 9 incremental (18). They were not repeated here.

## Phase 11 Testing-project regression results

These are historical Testing-project results from the prior approved test run, not tests repeated during the local fresh-install continuation. The gated Playwright configuration targeted only `wuotozejmcgnqclsdufx`; `AI_ENABLED=false` remained in force. Both suites used deterministic mock evaluation/generation with synthetic educational material. No external AI provider was called.

| Suite | Result | Observed coverage |
|---|---:|---|
| Phase 8 `assessment.spec.ts` | **6/6 passed** (2.6 minutes) | Learning feedback, autosave, cleared-response behavior and resumption; Exam answer-key withholding, scoring, mistake review and concurrent submit; expiry; pending essay scoring; concurrent independent essay-evaluation RPCs; cross-owner evaluation rejection; overall/subject-summary consistency; owner isolation; PRC TOS subject breakdown. |
| Phase 9 `phase9.spec.ts` | **6/6 passed** (1.8 minutes) | Mastery and analytics, concurrent event materialization, Smart Review refresh, repetition authorization/completion and conflicting outcomes, difficulty override, and study-plan collision/rescheduling behavior. |

Phase 8 concurrent essay checks ran independent RPCs for two essays plus a conflicting duplicate. They verified an unanswered/pending summary remained unscored with two pending essays, cross-owner evaluation returned `evaluation_unavailable`, completed essay/subject totals reconciled, and a later conflicting retry did not change the summary. Phase 9 checks verified eight independent event requests yielded one event and seven duplicate-prevented results; concurrent cycle authorization returned one request key; concurrent repetition completion applied once, returned seven idempotent results, and rejected a conflicting outcome.

The Phase 9 fixture needed a temporary quota increase; this was approved for the test run and restored. A read-only post-run check confirmed the original values (`app_limit=20`, `user_limit=5`, `window_minutes=60`, `reservation_timeout_minutes=10`). Post-run checks found zero Phase 9 rows in the seven owner-scoped learning tables, zero `phase9-e2e-*` subjects/materials/review sessions, and zero `phase8-e2e-*` subjects/materials/review sessions. Existing unrelated records were not deleted. These results establish application-level regression behavior, not fresh-install or complete schema parity.

Local quality validation also passed: full ESLint, TypeScript typecheck, **139/139 unit tests across 17 files**, production build, targeted database-security tests (**40/40**), and `git diff --check`. No dependency installation was performed. No files are staged, and no commit, push, merge, or deployment was made.

## Production configuration audit

No Vercel or production configuration was changed. The repository has no `vercel.json`, deployment workflow, Dockerfile, or Node engine pin. Current production requirements are:

| Area | Required preparation / finding |
|---|---|
| Vercel build/runtime | Use the lockfile and `npm ci`; build with `npm run build`. Pin a Vercel-supported Node LTS after confirming it against the deployed Next.js version and CI. Local validation used Node `v26.9.0`/npm `11.19.1`; no production runtime is established. Select a region close to the approved Supabase region and verify function duration against the measured generation flow. |
| Supabase public config | Set production `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the correct production project at build time. The publishable key is intentionally client-visible; never substitute a service-role key. Prefer the publishable key over the legacy anon key. |
| Canonical site URL | Set `NEXT_PUBLIC_SITE_URL` to the exact HTTPS production origin. Auth actions fall back to `http://localhost:3000`; `src/lib/env.ts` does not require/validate this variable. Add only exact production `/auth/callback` redirect URLs to Supabase Auth Site URL/allow-list; avoid broad preview wildcards. Verify confirmation and recovery links for `/dashboard` and `/update-password`. |
| Server-only credential | `SUPABASE_SERVICE_ROLE_KEY` is consumed in the `server-only` Supabase module for trusted RPC flows. Set it only as a Vercel server environment secret if those workflows are approved; do not prefix it with `NEXT_PUBLIC_`, inject it into browser code, or share it with preview builds. Rotate if exposure is suspected. |
| Storage | Preserve private `review-materials`, owner-folder policies, PDF-only MIME restriction, and 20 MiB limit. Verify settings and actual owner/cross-owner behavior in production only after explicit authorization. Application-side PDF signature/size checks are defense-in-depth and do not replace bucket limits. |
| AI/providers | Set `AI_ENABLED=false` explicitly in every Vercel environment. Keep provider keys unset, primary provider/model unset, and fallback list empty. `AI_FREE_ONLY` defaults true. Do not enable a paid fallback. The existing provider is not live-validated. |
| Quotas | `.env.example` shows 20 app / 5 user requests per hour, but the quota reservation RPC reads protected `ai_quota_config`; environment values alone do not prove or update the database policy. Production quota values and window/timeout must be reviewed from a protected database configuration before any provider enablement. No DB configuration was read or changed. |
| Test-only flags | Never set `PLAYWRIGHT_TEST`, `AI_TEST_MOCK_ENABLED`, `AI_TEST_ALLOWED_PROJECT_REF`, `PHASE7_E2E_ENABLED`, `PHASE7_TEST_*`, or synthetic account values in Vercel production. The mock gate is restricted to non-production and the fixed Testing ref. |
| Security headers | `next.config.ts` contains no security `headers()` rules, and no Vercel header configuration exists. Before a production canary, approve and validate HSTS (after HTTPS/domain readiness), `X-Content-Type-Options`, a suitable `Referrer-Policy`, restrictive `Permissions-Policy`, and a CSP/frame-ancestor policy compatible with Next.js, Supabase Auth, and the app. Do not copy an untested CSP; verify it in preview without weakening auth or script protections. |
| Error handling/logging | Auth actions now return generic provider errors and generation actions return generic failure responses; structured generation error details are stored server-side. Before production, verify logs exclude credentials, document text, tokens, and raw provider payloads; add alerting/retention policy and a tested generic error boundary. Do not expose SQL/provider messages. |
| Environment validation | `src/lib/env.ts` defines a Zod schema, but a repository search found no imports of it. Supabase/provider values are read directly in their modules; provider settings are separately parsed on use. Add a deployment preflight (or approved centralized startup validation) for required prod values, HTTPS origin, numeric timeout/quota bounds, and allowlisted provider/fallback identifiers before configuring Vercel. No code changes are made here. |
| Unused infrastructure settings | `.env.example` includes Cloudflare, OpenRouter, and Ollama placeholders; these providers are disabled/unverified. `OLLAMA_BASE_URL` defaults to localhost and is not a usable Vercel service endpoint by itself. Do not provision them or set their credentials without separate provider approval. |

### Relevant environment keys

| Key | Current default/example | Production handling |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Empty placeholder; optional in schema | Required for authenticated production flows; production HTTPS project only. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Empty placeholder | Required, public/client-safe key. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Empty legacy placeholder | Compatibility fallback only; do not set both without a migration plan. |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` in `.env.example` and auth fallback | Must be explicit HTTPS canonical origin in production. |
| `SUPABASE_SERVICE_ROLE_KEY` | Empty optional placeholder | Server-only secret; restrict Vercel scope and access. |
| `AI_ENABLED` / `AI_FREE_ONLY` | `false` / `true` | Keep `false` pending separate approval. |
| `AI_PRIMARY_PROVIDER`, `AI_PRIMARY_MODEL`, `AI_FALLBACK_PROVIDERS` | Empty / empty / empty | Remain unset/empty. |
| `AI_REQUEST_TIMEOUT_MS` | `30000`; provider schema allows 1000–120000 | No live provider without approved timeout/performance plan. |
| `AI_APP_QUOTA_PER_HOUR`, `AI_USER_QUOTA_PER_HOUR` | `20`, `5`; code bounds app 1–1000 and user 1–100 | Environment values are not proof of protected DB quota values. |
| `GROQ_API_KEY`, `CLOUDFLARE_*`, `OPENROUTER_API_KEY`, `OLLAMA_MODEL` | Empty placeholders | No credentials until provider eligibility/privacy approval. |
| `PHASE7_TEST_*`, `AI_TEST_*`, `PLAYWRIGHT_TEST` | Test process only | Exclude from production and ordinary previews. |

## Remaining Phase 10 limitations

| Limitation | Risk / recommended preparation |
|---|---|
| Production-like performance | Existing timings are local/single-run observations, not p95/load evidence. Measure dashboard/analytics queries, PDF processing, assessment autosave, concurrency, retries, and timeout behavior under representative synthetic load. Avoid unbounded evidence reads until query plans and product limits are agreed. |
| Accessibility | Existing 390/768/1440 smoke checks are not WCAG conformance. Conduct keyboard-only, screen-reader, focus-order, contrast, zoom/reflow, and error announcement checks; remediate with the existing design tokens. |
| Mixed-source generation duration | Phase 10 recorded about **1.4 minutes** for one mixed-source generation and **23.4 s** for deterministic PRC TOS generation. Establish repeated p50/p95 timing and Vercel function-duration fit. If unsuitable, present a product/architecture proposal for progress/resumption before changing runtime behavior or adding services. |
| Mixed assessment scoring | Current weight is 1 point/objective and 100 points/essay; with 3 objectives and 2 essays, objectives contribute ~1.48% of 203 points. A normalized 50/50 section proposal is documented but **not approved or implemented**. Obtain an explicit grading-policy decision before changing scores or UI explanations. |
| Prompt injection | Heuristic text screening and system instructions are defense-in-depth, not a live-model safety guarantee. Keep AI disabled; do not represent deterministic adversarial checks as provider validation. |
| Leaked-password checks | Testing Advisor warning is a Supabase Free Plan limitation. No paid plan/service is assumed. Require explicit risk acceptance or a separately approved product/platform decision; do not silently claim breached-password detection. |
| Other untested behavior | New-account registration, valid near-20 MiB PDF throughput, large assessments, screen-reader journeys, and contrast were not included in Phase 10 evidence. |

## Controlled live-AI validation plan — approval required

No external request is authorized by this report. Keep `AI_ENABLED=false` throughout deployment preparation.

1. **Eligibility and privacy gate:** for one provider/model, verify current account eligibility, free-tier rules, rate limits, structured JSON support, retention/training/data residency, deletion, subprocessors, and terms. Record evidence/date. If any requirement fails, do not call it.
2. **Data gate:** use only authored synthetic educational text/PDFs with no user, personal, confidential, or copyrighted exam content. Confirm provider request logging does not store raw source text/tokens.
3. **Secret/config gate:** separately approve exact provider/model and Vercel environment scope. Store its key only server-side. Keep `AI_FREE_ONLY=true`, fallback list empty, no paid billing/fallback, and explicit low app/user quota in the protected DB configuration. Use the existing server-side Zod/output/source-reference validation.
4. **One-request canary:** obtain written approval for the specific external request. In a non-production environment, perform one bounded request, inspect structured output and source references, usage/quota accounting, latency, and redacted logs. Stop on unsupported model, unexpected cost/usage, PII exposure, malformed output, or unexpected fallback.
5. **Failure and kill-switch check:** only if separately approved, verify rate-limit, timeout, provider error, and quota denial behavior without retries that violate free-tier limits. Turn `AI_ENABLED=false` immediately after the authorized window and verify providers remain disabled.
6. **Decision:** record deterministic mock results separately from genuine provider results. No paid service, automatic paid fallback, or production AI enablement is implied.

## Production migration, backup, rollback, and deployment sequence

This is a proposal, not authorization to execute.

1. Obtain a read-only production ledger/schema snapshot and confirm the exact project ref through a trusted channel. Reconcile every migration mapping and schema/RPC/grant/policy/trigger difference. Do not use `supabase db push`, migration repair, filename renames, or direct SQL until the mapping is approved.
2. Complete the disposable fresh-database procedure above and preserve checksums, test output, and restore rehearsal evidence.
3. Before any production migration, obtain explicit project-owner approval for the exact SQL files/checksums and execution window. Capture a database backup/PITR restore point using capabilities already available; verify a restore rehearsal. Separately inventory/back up private Storage object bytes/configuration and Auth settings—do not assume database backup includes them. If a valid recovery point cannot be made with current services, stop rather than introducing a paid service.
4. Prepare forward-only, reviewed SQL and compatibility sequencing. Apply one migration at a time under an approved operator, check ledger and postconditions after each, and stop on the first mismatch. Preserve service-role isolation, RLS, bucket limits, and event-trigger behavior.
5. Deploy the application with `AI_ENABLED=false`, approved production environment variables, exact auth callbacks, and reviewed headers. Run smoke checks against production only after explicit authorization; verify registration/recovery, owner isolation, Storage boundaries, existing assessment behavior, error handling, and logs.
6. **Rollback:** first roll back the Vercel application to the last compatible deployment if schema compatibility permits. Do not automatically reverse security grants or relax Storage limits. For an incompatible/irrecoverable schema/data issue, use the rehearsed provider-supported restore point or an explicitly reviewed forward corrective migration, accounting for data loss since the snapshot. Record incident owner and stop criteria in the change ticket.

## Final user acceptance scenarios

These are proposed production acceptance tests; none were run in this preparation.

1. Register a synthetic learner, confirm email, log in, request recovery, follow the callback, set a password, and confirm invalid/expired links and generic errors do not disclose account/provider details.
2. Create and edit a subject/topic; verify ownership, empty/loading/error states, mobile navigation, keyboard focus, and second-user isolation.
3. Upload a valid synthetic PDF; verify private owner access, size/type enforcement, processing status, useful extracted text, and cleanup. Reject oversized, wrong-MIME, malformed, encrypted, and scanned-only files without exposing internal errors.
4. Generate a deterministic/mock Custom Review and PRC TOS set only in an authorized test environment; verify source coverage, no invented citations/official answers, protected answer keys, and no provider calls.
5. Complete Learning Mode and Exam Mode: blank/cleared/whitespace/null response cases, autosave/resume, server expiration, answer-key withholding, score finalization, pending essays, duplicate submit, and mistake review.
6. Verify adaptive mastery uses actual objective evidence only, preserves historical scores, and shows meaningful empty states; exercise Smart Review, repetition-cycle completion, study plan priorities, completion, and rescheduling.
7. Check charts/analytics contain only real owner evidence; verify zero-data displays do not fabricate trends, PRC coverage does not invent competencies, and second-user access is denied.
8. Repeat relevant paths on mobile/tablet/desktop, keyboard-only and screen reader; verify contrast, focus visibility, reflow, pending/error announcements, duplicate-submit recovery, timeout recovery, and privacy-conscious logs.
9. Keep AI disabled for standard acceptance. If a later separate live-provider approval is granted, run only the synthetic one-request canary and failure/kill-switch plan above.

## Exact approvals required before execution

1. **Read-only Testing comparison:** authorize a read-only credential/schema export for `wuotozejmcgnqclsdufx`; confirm no production access. Do not reuse the active local dotenv target.
2. **Fresh-install reproducibility:** review and approve the required RLS bootstrap/platform prerequisite, then approve a clean disposable replay using the exact 13-file migration order. Confirm the runner cannot point to Testing or production for writes.
3. **Product decisions:** explicitly choose or defer mixed objective/essay weighting; explicitly accept or resolve the Free Plan leaked-password limitation. No default choice is made.
4. **Production configuration:** approve the production Vercel project/domain, runtime/region, environment variable scopes, Auth redirect allowlist, security header policy, logging/retention, and current platform function limits.
5. **Production migration:** provide exact production project ref, SQL checksums, order, approved window, backup/restore proof, operator, rollback owner, and explicit go/no-go. Approval for Testing is not production approval.
6. **Live AI:** separately approve the provider/model, terms/privacy findings, synthetic request content, rate/usage limits, secret scope, time window, and stop/kill-switch owner. No provider or paid service is selected here.
7. **Release acceptance:** require sign-off on the full student journey, accessibility/performance evidence, migration verification, and documented residual risks before production rollout.

## Recommended execution order

1. Reconcile and correct the *documentation* from read-only evidence; do not mutate migration history.
2. Obtain authorized read-only Testing access and produce the schema/migration comparison.
3. Resolve the RLS bootstrap prerequisite, obtain an authorized read-only Testing schema snapshot, and compare the complete catalog. Re-run the 13-file procedure from a clean disposable database after bootstrap approval.
4. Resolve product decisions and complete performance/accessibility acceptance.
5. Approve production Vercel/Auth/security configuration and rehearse backup/restore.
6. Obtain explicit production migration approval; apply reviewed migrations under operator control, verify, then deploy the app with AI disabled.
7. Run approved production smoke/acceptance checks and record a release decision. Treat live AI as a separate later approval and validation window.

## Previous targeted bootstrap/configuration validation (12-migration baseline)

This section supersedes earlier statements in this report that the bootstrap had not been executed. The final run used the direct cached Supabase CLI v3.5.0 executable and a newly generated disposable local project, `crimprep-p11-20880fed9979`, on Docker Desktop. The work directory is retained under `%TEMP%\CrimPrep-AI-Phase11-20880fed9979` for inspection.

| Check | Actual result |
|---|---|
| Safety context | `development`; `AI_ENABLED=false`; Docker context `desktop-linux`; engine `Docker Desktop|docker-desktop|linux`. No Testing or Production endpoint was used. |
| Migration manifest | At that time, exactly 12 unique manifest filenames matched the 12 official local migration filenames; all SHA-256 values matched. |
| Configuration transformations | `-TestConfigTransformations` passed against the actual `config.jsonc`: migration disable/re-enable, project ID replacement, all 8 active ports in range/unique/free, and safe endpoint diagnostics. The `${1}`/`${2}` replacement fix is covered by the resulting values. |
| Docker/config isolation | The initializer confirmed the local Desktop engine, loopback-only API `127.0.0.1:56001` and DB `127.0.0.1:56002`, no linked project reference in the temporary workspace, and no `SUPABASE_PROJECT_REF` override. CLI output containing keys and full endpoint URLs is suppressed; diagnostics show only loopback ports. |
| Fresh install | The initial migration ledger was absent and the public schema was empty. The standalone bootstrap succeeded, then `supabase migration up` applied **12/12** local migrations using the CLI's local default, without `--remote` or the experimental `--stack` flag. |
| Schema snapshot | **42/42** public tables RLS-enabled; **409** columns; **259** constraints (0 unvalidated); **105** indexes; **45** policies; **33** public functions; **12** local ledger entries. The refreshed [local snapshot](./phase11/local-schema-snapshot.json) includes effective PostgreSQL 17 `MAINTAIN` privileges. |
| Automatic RLS | **5/5** rollback-only probes passed: ordinary `CREATE TABLE`, `CREATE TABLE AS`, `SELECT INTO`, partitioned parent, and partition child. The `ensure_rls` event trigger is enabled and owned by `postgres`. |
| Privilege proposal test | Passed in a rollback-only transaction. All four unnecessary rights (`MAINTAIN`, `REFERENCES`, `TRIGGER`, `TRUNCATE`) were absent after the proposal; authenticated CRUD and service-role CRUD matched their pre-proposal baseline; scoped defaults were checked. No privilege change persisted. |
| Git/repository safety | `git diff --check` passed. No files were staged; no commit, push, merge, deployment, dependency installation, cloud write, or external AI call occurred. Existing unrelated changes were preserved. |

### Pre-hardening authenticated privilege baseline

The local catalog showed authenticated direct grants, all recorded as granted by `postgres`, on these 13 public tables: `ai_cache`, `ai_generation_jobs`, `ai_provider_usage`, `ai_usage_logs`, `generated_questions`, `material_chunks`, `material_sections`, `materials`, `review_session_sources`, `review_sessions`, `subjects`, `topics`, and `user_material_tos_mappings`. Each had `MAINTAIN`, `REFERENCES`, `TRIGGER`, and `TRUNCATE`. The first five also retained `SELECT` (not authenticated CRUD); the remaining eight retained `SELECT`, `INSERT`, `UPDATE`, and `DELETE`. `service_role` had all four CRUD privileges across the 13 tables.

Schema-scoped public-table defaults for both `postgres` and `supabase_admin` included CRUD plus those ancillary privileges; the catalog query found no global table defaults for these roles. `postgres` also has a similar scoped default in `storage`; `supabase_admin` has scoped defaults in `public`, `graphql`, `graphql_public`, and `supabase_functions`. The direct application-table entries and ownership are from `postgres`, matching the schema-scoped `postgres` defaults. The validated [privilege-hardening SQL](./phase11/proposed_authenticated_privilege_hardening.sql) revokes only the four ancillary privileges (`MAINTAIN`, `REFERENCES`, `TRIGGER`, `TRUNCATE`) from the 13 named tables and from `postgres`'s `public` table defaults; it preflights and fails if a matching global `postgres` default is present. The same privilege scope is now in the official local migration.

The local `postgres` role is not a member of `supabase_admin` and cannot administer that role's default ACL. The migration therefore leaves `supabase_admin` defaults unchanged, and the rollback-only test verifies they remain unchanged. This is an explicit limitation: if application tables may be created under `supabase_admin`, a separately authorized owner/admin must assess a schema-scoped correction for that role. The user reports the same narrowly scoped migration was already applied and independently verified on Testing; this run did not access or modify Testing.

### Prior 12-migration verdict (superseded)

**Historical local fresh-install validation: PASS**, using the guarded bootstrap plus the first 12 official migrations. The current synchronized run and final verdict follow.

**Production readiness at that point: NOT READY.** Full local-to-Testing schema parity remained unestablished. Production was not modified.

### Prior 13-migration fresh-install validation (historical; superseded)

The latest run used Supabase CLI 3.5.0 against a new disposable local project, `crimprep-p11-c8a004fe0ac1`, on Docker Desktop. Its API and database were loopback-only (`127.0.0.1:56101` and `127.0.0.1:56102`). The guarded RLS bootstrap ran only in this disposable database. `AI_ENABLED=false` was set; there was no linked project reference, Testing/Production connection, provider request, or migration reapplication to Testing.

| Validation | Actual result |
|---|---|
| Branch and safety | `development`; AI disabled; Docker Desktop Linux engine; no cloud link; no Testing/Production access. |
| Configuration and manifest | Initializer transformation test passed: 13 unique manifest entries exactly matched 13 migration files and all SHA-256 hashes, 8 ports were unique/valid/free, generated endpoints were loopback-only, and diagnostics contained no credentials. |
| Migration execution | Applied 12 base local migrations, ran the rollback-only privilege test, then applied `20261204032015_phase11_authenticated_privilege_hardening.sql` as local migration 13/13. The local ledger contains 13 entries in order. Both Supabase CLI invocations used the local default, without `--remote` or `--stack`. |
| Remote mapping | Local `20261204032015_phase11_authenticated_privilege_hardening` maps to the owner-reported Testing entry `20261204031609 phase11_authenticated_privilege_hardening`. It was not reapplied remotely. |
| Fresh schema snapshot | 42/42 public tables have RLS; 409 columns; 259 constraints; 105 indexes; 45 policies; 33 public functions; 22 table triggers; 1 application-related Auth trigger; 7 event triggers; 16 relevant role memberships; 12 default-privilege records; 5 extensions; 1 Storage bucket; and 13 migration ledger entries. Refreshed artifact: [local-schema-snapshot.json](./phase11/local-schema-snapshot.json). |
| RLS and privilege checks | 5/5 automatic-RLS probes passed. The privilege regression passed both before and after the migration in rollback-only transactions. After migration, 0/13 target tables exposed authenticated `MAINTAIN`/`REFERENCES`/`TRIGGER`/`TRUNCATE`, 0 matching authenticated `postgres.public` table defaults remained, and all 52 service-role CRUD checks passed. |
| Application SQL regressions | Phase 7: 33/33; Phase 7.5: 16/16; Phase 8: 16/16; Phase 9: 19/19. Phase 9 incremental exited successfully with its procedural assertions (the script emits no row summary). The Phase 11 privilege regression also exited successfully. Test SQL fixture changes rolled back. |
| Fixture cleanup | Two synthetic owners were provisioned through the disposable local Auth Admin API; their generated credentials were not printed. Both users were deleted by ID after tests; final matching user count: 0. |
| Schema comparison boundary | No Testing snapshot or query was made. Owner-reported Testing facts are recorded as such; exact object-by-object local/Testing parity is still pending. The 13-local/14-Testing ledger difference is reconciled by the existing merged Phase 7 mapping. |
| Repository safety | No packages installed; no cloud writes, commit, push, merge, or deployment. Existing unrelated changes and temporary reference files remain unstaged. |

The official migration uses the validated proposal's same target tables, four privilege revocations, `postgres`-only `public` schema default change, and fail-closed global-default preflight. The migration file's header and diagnostic wording identify its official/local role; no privilege scope, role, CRUD permission, service-role grant, policy, or owner behavior was broadened or changed. The 13-entry manifest is [local-migrations.sha256](./phase11/local-migrations.sha256); the initializer applies all official migrations only to the disposable local stack.

**Final local fresh-install verdict: PASS**, with the separately reviewed RLS bootstrap prerequisite and all 13 official migrations applied locally. Privilege and Phase 7–9 SQL regressions passed, and the local snapshot is ready for read-only comparison against an authorized Testing snapshot. **Full local-to-Testing schema parity remains unverified. Production readiness remains NOT READY** pending that comparison, bootstrap review against Testing, remaining product/security/performance/accessibility approvals, and explicit production authorization.

### Service-role privilege reconciliation review (historical pre-promotion)

This section records the pre-promotion review stage, based on owner-supplied read-only Testing ACLs and local call-site inspection. The disposable Docker project then had 13 ledger entries and the reconciliation was still a proposal; the later 14-migration promotion and local validation are recorded in the final section below. No Testing/Production connection or write occurred during that earlier stage.

| Area | Finding / status |
|---|---|
| Complete Testing ACL evidence | Owner supplied ACLs for all 42 tables: 22 with all eight table privileges, six PRC reference tables with `SELECT`, and the 14 previously detailed tables (including separate column grants). All reported direct grantors and object owners are `postgres`. |
| Runtime direct access | Source audit found 12 direct `trusted.from()` tables. The proposed SQL resets all 42 to the minimum matrix in [service-role-least-privilege-plan.md](./phase11/service-role-least-privilege-plan.md): 12 with required direct rights and the remaining 30 with none. Six PRC reference tables use authenticated owner/RLS reads, not the trusted client. |
| `spaced_repetition_items` | PostgreSQL requires table-level `SELECT`, `INSERT`, and `UPDATE` for the current `ON CONFLICT` upsert; a dedicated SECURITY DEFINER upsert RPC would be a separate design if avoiding table-wide reads is preferred. |
| RPC/function ACLs | Keep EXECUTE on the 18 server RPCs for `postgres`/`service_role`; revoke `service_role` from the 12 internal functions. Preserve the three reported trigger functions' NULL explicit ACL/effective API-role EXECUTE baseline. |
| Defaults | Testing's reported `postgres/public` ACL defaults remain the comparison baseline. The disposable local `pg_default_acl` catalog has no explicit global `postgres` rows; `acldefault('f','postgres')` includes implicit global `PUBLIC EXECUTE`. The proposal changes only `postgres/public` schema-specific defaults, does not alter global or platform-managed defaults, and cannot remove implicit global function execution. Newly created tables and sequences have no API-role access; new functions require explicit per-function `REVOKE`/`GRANT`. |
| Runtime behavior | On `SET LOCAL ROLE service_role`, all eight required direct reads, difficulty preference insert/update, mastery snapshot insert, TOS allocation insert, and the spaced-repetition conflict upsert succeeded. Actual `SELECT` was denied on each of the 30 non-runtime tables; forbidden DELETE, UPDATE, and TRUNCATE probes failed as expected. |
| ACL contract | Proposal postconditions and the regression contract passed against all 42 table/column ACLs: exact 12-table minimum, no excess CRUD or `MAINTAIN`/`REFERENCES`/`TRIGGER`/`TRUNCATE`, 18 RPC grants retained, 12 internal function grants removed, trigger-function effective grants preserved, and scoped API defaults removed in-transaction. |
| Fixture isolation/cleanup | Synthetic Auth, blueprint, session, and assessment fixtures were created as `postgres`; runtime probes ran separately as `service_role`. Both transactions rolled back. Final checks found zero matching synthetic users, sessions, or repetition rows; the 13-entry ledger and pre-test ACL baseline remained. `AI_ENABLED=false`; no provider call or cloud access. |
| Test credential coupling at that time | The earlier SQL-only review had not yet separated browser fixture administration. The later local application-acceptance section below records the allowlisted `docker exec`/`psql` adapter; the remote Testing admin path remains unverified. |
| Bootstrap difference | `public.rls_auto_enable()` remains platform-managed in Testing; no body synchronization is proposed. |
| Review artifacts | [proposed_service_role_least_privilege_reconciliation.sql](./phase11/proposed_service_role_least_privilege_reconciliation.sql) and [phase11-service-role-reconciliation-local.sql](../tests/integration/phase11-service-role-reconciliation-local.sql) remain outside the official migration sequence. [phase11-service-role-least-privilege-postgres.sql](../tests/integration/phase11-service-role-least-privilege-postgres.sql) asserts the complete 42-table target. |

**Historical verdict: targeted local behavior PASS; reconciliation was then ready for independent SQL review, not cloud application.** Later application-level validation exposed an additional minimal permission requirement, documented below. No Testing or Production change is authorized by this result.

## Phase 11 least-privilege closure — historical 13-migration state, 2026-12-04

Executed by `scripts/phase11/run-least-privilege-local.ps1` against only the existing healthy Docker Desktop container `supabase_db_crimprep-p11-20880fed9979`. The runner verified branch `development`, `AI_ENABLED=false`, no linked project reference, and the 13-entry local migration ledger. Each SQL test uses a rollback-only transaction; no migration was applied and no cloud database was accessed.

| Validation | Actual result |
|---|---|
| 42-table ACL and effective column contract | PASS; exactly 12 direct runtime tables, no direct runtime access to the other 30, and no excess `TRUNCATE`, `REFERENCES`, `TRIGGER`, or `MAINTAIN`. |
| Direct runtime operations | PASS; all eight direct reads and required difficulty/mastery/TOS writes succeeded. All prohibited read/write probes failed. |
| Application repetition upsert | PASS; used the `materializePhase9Attempt` payload shape against a stale conflict row; exactly one row remained with the expected `custom:` subject key, label, 0 interval, approximately 24-hour due date, and lapse count 1. |
| Retained runtime RPCs | PASS, 18/18 under `SET LOCAL ROLE service_role`, covering deterministic mock AI job/quota/finalization/cache, both assessment modes, essay evaluation, mistake review, adaptive repetition/events, and study planning. Quota success and user-limit denial were both verified. |
| Owner isolation and answer-key security | PASS; two synthetic authenticated owners saw only their own review session. Authenticated access to the answer-key table was denied while an attempt was in progress. Learning essay evaluation completed; the answered Exam Mode essay stayed pending. |
| Triggers and RLS | PASS; Auth user/profile creation, profile timestamp update, generated-question constraints, assessment summary refresh, and automatic RLS on a newly created public table were exercised. |
| New-object default privileges | PASS with a documented limitation: table and sequence probes denied API-role privileges. A newly created function inherited global `PUBLIC EXECUTE` despite schema-scoped revokes; explicit per-function revocation plus a service-role grant restricted it correctly. No global default was changed. |
| Cleanup and baseline | PASS; all transactions rolled back, quota returned to 20/5, 13 migrations and 42 RLS tables remained, explicit default ACLs were unchanged, and no synthetic records or probe objects remained. No external AI provider was called. |

The public-function contract now rejects missing explicit ACLs and unexpected `PUBLIC EXECUTE`; only the three previously documented trigger-function baselines are exempt. At the time of this SQL-only closure, browser fixture administration had not yet been separated. The subsequent local application-acceptance run below provides that local path; remote Testing administration, Testing's global default ACL catalog, and the platform-managed RLS bootstrap remain unverified.

**Final local verdict: PASS for the targeted least-privilege closure tests; NOT approved for Testing or Production application.** Global defaults remain untouched, and future application function migrations must explicitly revoke `PUBLIC` and grant only intended callers.

## Phase 11 local application-level permission acceptance — historical 13-migration state

The acceptance run remained on `development` and used only the verified disposable local Docker Desktop project `crimprep-p11-20880fed9979` (`http://127.0.0.1:56001`). The runner verified Supabase CLI 3.5.0, Docker Desktop, the 13-entry migration ledger, 42 RLS-enabled public tables, `AI_ENABLED=false`, no linked project reference, and the original 20/5 quota values. It used the existing Playwright and Chromium installations; no dependency was installed. `.env` and `.env.local` hashes were unchanged, process environment values were restored, and credentials were not printed.

| Validation | Actual result |
|---|---|
| Initial unfiltered browser run | 34 tests: **19 passed, 3 failed, 12 did not run** (exit 1). Failures identified an owner-context issue in the test helper, a missing runtime permission for the Phase 9 snapshot upsert, and a dashboard overflow at 390px. |
| Targeted required-flow rerun | **31 passed, 0 failed, 2 skipped** (exit 0) across authentication, Review Studio/materials and Storage, Custom Review and PRC TOS generation, Learning/Exam Mode, autosave/resumption, expiration, essay evaluation, answer-key protection, owner isolation, quota enforcement, adaptive learning, Smart Review, repetition, and study planning. The two scenario-gated mock tests were run separately below. The independent responsive-route audit was excluded from this targeted run after its failure in the unfiltered run. |
| Deterministic failure mock | **1 passed, 0 failed, 0 skipped** (exit 0); failed generation leaves no partial question rows. |
| Deterministic timeout mock | **1 passed, 0 failed, 0 skipped** (exit 0); timed-out generation leaves no generating job. |
| Final targeted totals | **33 passed, 0 failed, 2 skipped** across the targeted suite and both additional mock scenarios (35 test executions; the two skips were the separately exercised scenario gates). |
| Owner isolation correction | The initial owner-RLS browser check attempted to switch users in an already authenticated page and failed at `/login` → `/dashboard`. It now uses a separate Playwright browser context for owner B; the required-flow rerun passed. |
| Runtime ACL defect and narrow fix | Phase 9 logs showed `mastery_snapshot_save_failed: permission denied for table mastery_snapshots`. The runtime uses `upsert(..., { onConflict: "id", ignoreDuplicates: true })`; a disposable-local transaction proved that `INSERT` plus column-only `SELECT(id)` succeeds on this conflict path and that the transaction rolls back. The local proposal and ACL contract now preserve table-level `SELECT=false`, grant `INSERT` plus `SELECT(id)` only, and assert no other snapshot columns are readable. The application rerun completed all six Phase 9 tests without the prior permission error. |
| Privilege contract and isolation | The persisted proposal postconditions were checked through the local 42-table/table-column ACL contract. Runtime PostgREST operations used the restricted local `service_role`; fixture reads/writes, quota snapshot/restoration, Auth-user deletion, and assertions used the fixed-container `docker exec`/`psql` administrative adapter. Storage cleanup used the synthetic owner's authenticated session. No administrative credential was supplied to browser code. |
| Cleanup and configuration | PASS. Synthetic accounts, owner rows, and Storage objects were removed; quotas returned to 20/5; the migration ledger remained 13 and all 42 tables retained RLS. Global default ACLs were unchanged; local config-file hashes were unchanged; no AI provider keys were passed to the app server and generation used deterministic mocks. |
| Initial responsive audit | The pre-fix suite failed at `/dashboard`/390px (document width 567px). A later targeted trace corrected the initial `companion-orbit` attribution: the overflowing content was the greeting `<h1>` with an unbroken 32-character display-name token; the DOM element bounds alone did not reveal the overflowing text width. |
| Responsive correction | Added `break-words` to the dashboard greeting. The existing assertion remains unchanged and passed at 390, 768, and 1440px across all five authenticated routes. This is a focused defect correction, not the broader Phase 13 UI redesign. The complete success-path suite rerun is recorded below. |

[`run-application-permission-e2e-local.ps1`](../scripts/phase11/run-application-permission-e2e-local.ps1) provides the repeatable local path. [`phase11-local-admin.ts`](../tests/integration/e2e/phase11-local-admin.ts) confines administrative SQL to the exact healthy local container and an application-table allowlist; local Auth user creation uses the public local Auth API, while test-time table/quota administration never uses the application runtime credential. The exact-Testing mock gate remains intact. No Testing or Production connection/write, migration-history repair, deployment, commit, or push occurred.

**Historical Testing migration approval readiness: NOT YET.** This status predates the final reconciliation application. The current owner-reported Testing mapping and final local acceptance are recorded below; remote application-level acceptance remains unverified because a separate Testing administrative path has not been supplied.

## Final service-role migration synchronization and acceptance — 2026-12-04

This final cycle stayed on `development`, kept `AI_ENABLED=false`, used deterministic mock generation, and touched only disposable local Supabase stacks. Testing migration state and verification below are owner-reported; this cycle did not connect to, query, or modify Testing or Production.

| Validation | Actual result |
|---|---|
| Local/remote migration mapping | The CLI-created local migration `20261204065449_phase11_service_role_least_privilege_reconciliation.sql` maps to the owner-reported already-applied Testing migration `20261204064939 phase11_service_role_least_privilege_reconciliation`. The ledger remains intentionally non-1:1: 14 local files map to 15 reported Testing entries because local Phase 7 combines two remote records. No Testing migration was reapplied. |
| SQL semantics and checksum | The official local migration body is an exact match to the reviewed reconciliation proposal after stripping the comment-only header. Its SHA-256 is `5f4379412fad28805480c6e5cdbdcfd7eb214c0171a4752c6fa0432162c65951`, matching the manifest. The remote SQL was not fetched in this run; claimed remote parity is limited to the owner-supplied migration-application and ACL verification evidence. |
| Configuration and manifest | Initializer transformation checks passed: exactly 14 migration files and unique manifest entries matched by name and SHA-256; all eight generated ports were unique, valid, and free; Docker targeted the local Desktop engine; remote project linkage was absent; diagnostics were credential-redacted. |
| Fresh local installation | The guarded initializer created disposable project `crimprep-p11-9de66128d6bb`, verified loopback endpoints (`127.0.0.1:56101` API, `127.0.0.1:56102` database), applied the reviewed local RLS bootstrap prerequisite and all 14 official migrations in order, and reported ledger 14/14. No cloud `--remote` operation was used. |
| Bootstrap and ACL regressions | Automatic RLS probes passed 5/5 for ordinary `CREATE TABLE`, `CREATE TABLE AS`, `SELECT INTO`, and partitioned parent/child tables. The three rollback-only Phase 11 SQL regressions all passed: 42-table ACL contract; all 18 retained runtime RPCs; default privilege, trigger, owner-isolation, answer-key, runtime-operation, and spaced-repetition upsert checks. Required/prohibited operations were verified under `service_role`; no global defaults were changed. |
| Local schema snapshot | Refreshed local-only snapshot reports 42 tables (42 RLS-enabled), 409 columns, 259 constraints, 105 indexes, 45 policies, 33 public functions, 22 table triggers, one application Auth trigger, seven event triggers, 16 relevant role memberships, 12 default-privilege entries, five extensions, one Storage bucket, and 14 ledger records. It contains catalog/schema metadata only, not table rows or Storage object contents. |
| Existing disposable application database | The validated browser-test project `crimprep-p11-20880fed9979` was verified healthy, unlinked, loopback-only, and at 13 entries before synchronization. Local `supabase migration up --workdir` applied only the new pending migration; the ledger became 14, RLS remained 42/42, quota remained 20/5, and checks confirmed the service-role `materials SELECT` grant absent, `mastery_snapshots(id)` SELECT present, and the retained quota RPC executable. |
| Application permission/browser suite | On the synchronized disposable database, the complete success scenario passed **32 tests, 0 failed, 2 skipped**. The separately gated deterministic failure and timeout scenarios each passed **1/1**. Aggregate: **34 passed, 0 failed, 2 skipped** across 36 executions. Coverage included authentication/material and private Storage ownership, Custom Review and PRC TOS generation, Learning/Exam Mode, autosave/resumption, expiration, scoring, answer-key protection, pending/concurrent essay evaluation and submission, owner isolation, quota enforcement, adaptive learning, repetition, and study planning. |
| Responsive acceptance correction | The initial 390px failure measured 567px document width. Detailed local trace found the source was a long unbroken 32-character display-name token in the dashboard greeting—not the decorative orbit. Added `break-words` to that heading; the existing width assertion was not weakened or removed. The focused responsive test passed at 390, 768, and 1440px across `/dashboard`, `/subjects`, `/library`, `/review`, and `/analytics`; it also passed within the complete success scenario. This is a narrow correction, not a Phase 13 redesign. |
| Admin credential boundary and cleanup | The E2E admin helper refuses a remote URL or disabled local gate before constructing a Supabase client; focused unit tests passed 2/2. Every browser scenario's postflight confirmed synthetic account/data cleanup, quota restoration to 20/5, unchanged global defaults and local configuration hashes. No admin credential entered application/browser code, no provider was called, and no new dependency was installed. |
| Project validation plan | Standalone runtime validation passed **5/5**: lint, typecheck, unit tests (**142/142**), production build, and the local landing-page HTTP 200 probe. |
| Scope and remote evidence | No Testing/Production access, permission modification, migration-history repair, commit, push, merge, or deployment occurred. The owner reports Testing's mapped migration was applied and verified earlier; this report does not independently verify the live remote SQL or catalog. |

The safe [Testing application acceptance procedure](./phase11/testing-application-acceptance-procedure.md) is prepared, but remote application-level tests remain blocked: no separately authorized Testing fixture-administration connection or isolated job was supplied or verified. The local-only admin adapter must not be used remotely, and the narrowed runtime service-role key must not administer fixtures. Do not broaden grants to bypass this blocker.

**Final verdict: local migration synchronization and disposable-local acceptance PASS.** The 14-file local sequence is mapped and validated; the owner-reported Testing migration is already applied and was not replayed. **Testing application acceptance remains NOT VERIFIED; Production remains NOT READY** pending a separately approved remote admin/fixture process, read-only Testing preflight, full remote acceptance evidence, and remaining production approvals. No Phases 12–15 were started.

## Phase 11 Testing acceptance preparation — 2026-12-04

This follow-up remained on `development`, kept `AI_ENABLED=false`, and did not connect to either cloud project. The supplied [Testing migration reference](../Phase11_Testing_Service_Role_Migration_Reference.txt) was compared with the official local migration [20261204065449](../supabase/migrations/20261204065449_phase11_service_role_least_privilege_reconciliation.sql). The reference is owner-supplied evidence; it was not fetched from Testing during this task.

| Review | Result |
|---|---|
| Core ACL operations | Semantic intent matches: both reset `service_role` table and column privileges across the same 42 public relations, regrant the reviewed direct-operation matrix (including `mastery_snapshots(id)` and the table-level `spaced_repetition_items` upsert requirement), revoke the same 12 internal function EXECUTE grants, apply the same three schema-scoped default-privilege revokes, and preserve the 18 runtime RPC grants by omission. No grant/revoke discrepancy was found in the supplied operation body. |
| Executable migration equivalence | **Not identical in behavior.** The local migration wraps the same ACL operations with additional preflight and postcondition blocks absent from the supplied remote reference. Local-only checks require `current_user = postgres`, exactly the expected 42 postgres-owned public tables and 12 postgres-owned helper functions, no explicit global postgres default ACL grants to PUBLIC/API roles, exact effective table/column grants, the required RPC/trigger-function execution baselines, and zero remaining schema-scoped API defaults. These checks do not add grants, but can abort where the supplied SQL would continue. Testing's global default-ACL catalog remains unverified, so compatibility of the local preflight with that catalog is not established. Do not replay either migration to resolve this difference. |
| Current browser inventory | `playwright test --list --config=playwright.phase11-local.config.ts` discovered **34 tests in 6 files** without executing tests, starting the app, or contacting a database. Inventory: auth/responsive 6, landing 1, assessment 6, Phase 9 6, Review Studio 10, and PRC TOS 5. The inventory matches the previous acceptance run's 34-case success scenario (32 passed, 2 scenario-gated skips); the two gated failure/timeout cases each passed 1/1 in their separate runs. No required coverage is missing from the discovered inventory. |
| Test execution | No browser, database, migration, or remote test was executed in this preparation. The test-list command used placeholder local-only environment values solely to satisfy config loading; no credential or remote endpoint was supplied. |
| Testing procedure | Updated [Testing application acceptance procedure](./phase11/testing-application-acceptance-procedure.md) with an exact Testing project/endpoint allowlist (`wuotozejmcgnqclsdufx`), fail-closed target checks, synthetic run-ID/fixture manifest, runtime-vs-admin credential separation, full quota snapshot/restoration, exact-ID cleanup, no-migration rules, and explicit Production exclusion. |

**Current verdict: Testing acceptance procedure prepared for owner/security approval; remote execution is NOT READY.** A separate approved Testing administrative fixture/setup/cleanup mechanism has not been supplied or verified. Do not use the runtime service-role credential or local-only admin adapter for this gap. Production remains **NOT READY**. No Testing/Production access, global privilege changes, dependencies, commits, pushes, merges, deployments, or Phases 12–15 work occurred.

## Phase 11 Testing administration review evidence — 2026-12-04

The user supplied the following independently verified, read-only Testing evidence for review packaging: **zero explicit global postgres API-role default grants; zero explicit postgres/public scoped API-role default grants; 42/42 RLS-enabled tables; 15 migration records**. This report did not connect to Testing or re-query those values. The reported default-ACL findings address the local migration's explicit-default preflight condition for that observed state; they do not remove the documented distinction between the local migration's additional preflight/postcondition guards and the supplied remote SQL body.

The acceptance procedure now references the separate [proposed Testing fixture administration design](./phase11/proposed-testing-fixture-administration.md). It specifies a one-shot, target-allowlisted Testing process, separate protected administrative credentials, no admin credential in the app/browser job, synthetic run-scoped cleanup, full quota snapshot/restoration, and Production exclusion. The proposal is **not implemented, provisioned, approved, or executed**. The existing E2E administrative helper remains local-only, and no runtime permissions were broadened.

**Current verdict at this checkpoint: latest Testing ACL/RLS/ledger evidence is user-supplied; remote application acceptance remains NOT EXECUTED and is blocked on approval and provisioning of the isolated administrative mechanism. Production remains NOT READY.**

## Phase 11 Testing administration implementation — 2026-12-04

This implementation stayed on `development`, used `AI_ENABLED=false` for local checks, and did not connect to Testing or Production, provision credentials, change database permissions, apply migrations, install dependencies, or execute Playwright browser cases.

| Area | Actual result |
|---|---|
| Local-only administration process | Added [`testing-admin.ts`](../scripts/phase11/testing-admin.ts) and [`testing-admin-contract.ts`](../scripts/phase11/testing-admin-contract.ts), exposed through `npm run phase11:testing-admin`. Commands: `prepare`, guarded `set-quota`, and exact-run `cleanup`. The process checks `development`, explicit approval, exact project ref/API/database host, TLS verification, 15-ledger/migration/RLS/default-ACL preflight, `AI_ENABLED=false`, absent provider/runtime credentials, and full quota row shape before operations. It does not invoke Supabase CLI, run migrations, or launch application/browser processes. |
| Credentials and child isolation | The admin process requires distinct Auth/Storage and database-admin inputs. It rejects any `*_SERVICE_ROLE_KEY` and known provider key in its own environment. The psql child gets an allowlisted OS/database environment only; app/Playwright import fails closed if any `PHASE11_TESTING_ADMIN_*` value is present. Unit tests cover wrong project, wrong API/DB endpoint, TLS, duplicate options, Production/provider/runtime credential rejection, sanitized child environment, and manifest tampering. |
| Run lifecycle | Creates two UUID-scoped synthetic Auth users, records only synthetic identities and the quota row snapshot in a manifest outside the repository, supports compare-before-update for quota fields, and restores/verifies the complete original quota row. Recovery is rerunning cleanup against the preserved manifest; it handles partially created/deleted users and removes only run-owned Storage and public rows selected by the exact synthetic owner IDs. No broad truncation or arbitrary IDs are accepted. |
| Browser inventory and helper audit | Existing privileged test helper call sites were inspected in assessment, Phase 9, Review Studio, and TOS specs. They include `auth.admin.listUsers`, answer-key reads/deletion, quota writes, usage-log seeding, and run-data snapshots/cleanup. They still depend on the local-only privileged helper and are not adapted to remote Testing credentials. A fresh Playwright `--list` with synthetic local placeholders confirmed **34 tests in 6 files**; no cases were deleted or edited for this change. |
| Focused validation | Admin contract unit tests: **13 passed, 0 failed**. TypeScript project typecheck: passed. Focused ESLint on all changed TypeScript sources: passed without warnings. Runner `--help`: passed without a remote connection; `prepare` without the approval gate failed closed before database access. Playwright `--list`: **34 discovered, 0 executed**. `git diff --check`: passed. |
| Project validation plan | Standalone eval plan passed **5/5**: lint, typecheck, unit tests (**155/155**), production build, and local landing HTTP 200 probe. No database or remote project was contacted. |

**Remaining approval requirements / verdict:** This is an executable Testing-targeted admin process implementation, not permission to run it against Testing. No Testing credentials were provisioned or remote operations performed. The proposed database URL uses `postgres` and therefore has broad owner authority; owner/security must approve that authority or supply a narrowly scoped alternative, and must approve the Auth/Storage admin key and certificate. `psql` is unavailable in this environment, so connection and TLS compatibility are unverified. Independent review is still required for the exact-ID cleanup and direct Storage deletion behavior. The full 42-table ACL matrix and 18 runtime RPC grants are not re-asserted by this process; keep their existing separate verification. Before remote browser acceptance, resolve privileged helper calls through a separate approved coordinator without granting more runtime privileges, then execute all 34 cases with deterministic mocks. Preserve the implicit global `PUBLIC EXECUTE` default for newly created functions; each future application function migration must explicitly revoke it. **Testing acceptance: NOT READY / NOT EXECUTED. Production: NOT READY.** No Phase 12–15 work began.

## Phase 11 Testing coordinator and final preflight implementation — 2026-12-04

This targeted cycle remained on `development`. It did not load Testing or Production credentials, contact either cloud database, modify database state/default ACLs, apply migrations, invoke providers, install packages, execute browser tests, or commit/push/deploy. `AI_ENABLED=false` remains a required gate. Existing Playwright specs were not edited; the previously inventoried **34 browser cases** remain, but are **not executed**.

| Area | Actual result |
|---|---|
| Existing PostgreSQL tooling | The exact healthy disposable Phase 11 Docker container was previously checked and supplies PostgreSQL client **17.12** with a CA bundle. No host `psql`, Supabase CLI, package install, or new dependency was needed. The admin CLI now verifies the exact Docker Desktop context/container. It sends its remote connection URI through stdin to container `psql`, not argv or environment. No Testing connection was made. |
| Narrower administrator | Replaced the rejected `postgres` database URL requirement with a dedicated `phase11_testing_admin` login. Its preflight requires non-superuser, no CREATEDB/CREATEROLE/replication, NOINHERIT, no role memberships, no database/public CREATE, and explicitly checks the BYPASSRLS capability required by the current cross-owner coordinator. Auth/Storage use a separate credential and API, never direct `auth.users`/`storage.objects` SQL. Role provisioning/grants remain owner-managed and unverified. |
| Isolated coordinator | Added a run-scoped loopback-only coordinator (`127.0.0.1`, ephemeral bearer token) and a structured E2E adapter. It accepts no SQL text; binds all owner-table access to the two manifest IDs; restricts reference tables to reads; limits fixture inserts to `ai_usage_logs` and `user_material_tos_mappings`; limits adaptive-snapshot upserts; blocks direct generated-answer/answer-key inserts; and limits quota updates to compare-before-update against the manifest. The app/web-server configurations explicitly clear admin credentials and the coordinator capability. The local Docker admin path remains local-only. |
| Full Testing preflight | Implemented a read-only check for the exact 42-table/effective-column runtime ACL matrix, the 18 required runtime RPCs, 12 internal function restrictions, three retained NULL-ACL trigger functions and their effective EXECUTE access, 42/42 RLS, exactly 15 migration records including `20261204064939`, explicit global/scoped defaults, implicit global `PUBLIC EXECUTE`, admin-role scope, and quota row shape. It is **not run against Testing** in this task. The three trigger-function NULL ACLs are treated as the verified exception, not silently rewritten. |
| Cleanup/credential boundaries | Auth-user matching is limited to the two manifest aliases and run metadata; private Storage listing/deletion is limited to exact owner prefixes; SQL cleanup remains exact-owner-ID only. Quota restoration and interrupted-run manifest recovery remain compare-before-update. No administrative credential is passed into the Playwright or app process; the separately generated loopback token is the only coordinator capability given to the test runner. |
| Targeted validation | Phase 11 admin/coordinator/local-admin unit suites: **26 passed, 0 failed**. Project TypeScript typecheck: **passed**. ESLint on all changed TypeScript/config sources: **passed, 0 warnings**. `npm run phase11:testing-admin -- --help`: **passed**. A first targeted pass caught test expectation/type issues; they were corrected and the final targeted validations passed. No database or browser test was run. |

**Remaining manual setup and approvals:** Owner/security must provision and review the exact object grants for `phase11_testing_admin`, explicitly approve or reject its BYPASSRLS authority, provide the distinct Auth/Storage administrative credential, approve the CA trust source and one Testing-only run window, and ensure the test runner has only the restricted runtime key, synthetic owner logins, and ephemeral coordinator capability. A no-BYPASSRLS per-owner authenticated coordinator remains the safer alternative if BYPASSRLS is not approved. After provisioning, the full preflight must pass on Testing before the 34 browser cases are run; then cleanup and quota restoration must be verified. No remote results are claimed. **Remote Testing execution readiness: BLOCKED pending role/key provisioning and owner approval. Testing acceptance: NOT EXECUTED. Production: NOT READY. Phases 12–15: not started.**

## Phase 11 simplified Testing acceptance readiness — current

The permanent BYPASSRLS-role proposal is **not approved** and is not a prerequisite for the simplified acceptance path. The historical proposal is explicitly superseded in [the fixture-administration record](./phase11/proposed-testing-fixture-administration.md); do not provision its role or run its coordinator. This cycle prepared a browser-driven checklist using two ordinary synthetic authenticated users and existing application/runtime permissions. It did not contact Testing or Production, provision credentials, change the database, run browser tests, or alter the existing 34 test cases.

| Area | Current status |
|---|---|
| Checklist | Prepared in [Testing application acceptance procedure](./phase11/testing-application-acceptance-procedure.md), with concrete user-flow steps for authentication, private material management, deterministic Custom Review and PRC TOS generation, Learning/Exam Mode, autosave/resumption, answer-key protection, essay pending/completed states, analytics/adaptive learning, spaced repetition, study planning, owner isolation, expiration, and cleanup. |
| Local automated evidence | Preserved: local browser acceptance previously reported 34 passed, 0 failed, 2 skipped across 36 executions; the two gated mock cases passed separately. The existing inventory remains 34 cases. Local admin/coordinator tests previously passed 26/26. These are local results and were not rerun because this documentation-only cycle found no code regression. |
| Remote Testing database evidence | Still owner-reported only: 15 migration records, 42/42 RLS-enabled tables, and the applied reconciliation mapping. No independent Testing query or write was made during this cycle. |
| Remote application acceptance | **Not executed; zero remote application scenarios verified.** The current 34-case Playwright suite depends on privileged `createE2ETestAdmin()` helper operations and is not approved to run against Testing as-is with the restricted runtime credential. The checklist's ordinary-user flows can be performed manually through the Testing application; owner-only account setup (if signup is disabled), optional quota setup, direct protected-row assertions, exact-ID cleanup, and restoration are isolated as separate authorized-owner actions. |
| Privileged coverage limits | Without an authorized database/Auth owner, do not attempt quota mutation or usage-log seeding, direct protected-table/ACL assertions, direct timer edits, or administrator-driven cleanup. Mark those scenarios Not Run rather than broadening runtime permissions. |
| Safety | `AI_ENABLED=false`; deterministic mock-only generation; no provider calls, remote credentials, BYPASSRLS provisioning, global default change, dependency install, migration, commit, push, merge, or deployment. Production remains excluded. |

**Current verdict: ACCEPTANCE EXECUTION READINESS — CHECKLIST PREPARED, OWNER APPROVAL STILL REQUIRED.** Testing application acceptance is not yet verified. Run only after an authorized operator confirms the exact Testing application target, mock-only configuration, synthetic accounts, and approved cleanup plan. Preserve the restricted runtime permissions; use the owner's separate exact-ID operations only for the privileged steps listed in the checklist. Production remains **NOT READY**. Phases 12–15 have not started.

## Phase 11 Testing acceptance execution — preflight blocked

The approved execution attempt stopped before starting the application because the required catalog-level preflight could not be independently completed. This section supersedes the earlier "checklist prepared" verdict for the current attempt; it does not change the local Phase 11 results or the 34-case browser inventory.

| Check | Actual result |
|---|---|
| Branch and Testing API target | Branch was `development`. The Testing-specific URL matched `wuotozejmcgnqclsdufx.supabase.co`; Auth health returned **200**. Project identity was user-confirmed. The Testing application origin was not started or independently verified. |
| Runtime permission probes | Using the Testing runtime key, valid zero-row reads of `assessment_attempts` and `assessment_responses` returned **200** with empty results. A zero-row read of protected `generated_question_answers` returned **403**, as expected. An earlier `assessment_responses?select=id` request returned **400**; the corrected `select=*` zero-row request returned **200**. These probes are not a substitute for the full permission contract. |
| Migration/RLS/ACL preflight | The reported **15 migration entries**, **42/42 RLS-enabled tables**, full **42-table ACL contract**, and **18 runtime RPC permissions** remain owner-reported and unverified in this execution. The runtime credential cannot verify catalog-level state, and no dashboard SQL was submitted. |
| Mock-only configuration | `AI_ENABLED=false` was present in environment files. The deterministic mock gate variables were not configured there. The application was not started, so no provider calls occurred. |
| Remote application scenarios | **0 passed, 0 failed, 0 skipped, 11 unexecuted.** Execution stopped before opening a run window or creating/using synthetic accounts. The privileged 34-case Playwright suite was not run. |
| Writes and cleanup | No Testing records, accounts, quotas, permissions, migrations, or configuration were changed; no cleanup was required. Production was not accessed. |

**Current verdict: BLOCKED BEFORE TESTING APPLICATION ACCEPTANCE.** Resume only after an authorized owner supplies read-only evidence for the 15 migration records (including `20261204064939`), 42/42 RLS-enabled tables, the complete reviewed 42-table ACL contract, and all 18 runtime RPC permissions. Also establish the Testing application origin, process-only deterministic mock configuration, a bounded run window, and synthetic account IDs before executing the 11 ordinary-user scenarios. Do not share credentials or grant additional runtime permissions. Production remains **NOT READY**; Phases 12–15 have not started.

## Phase 11 Testing acceptance execution — 2026-12-04

This final run supersedes the earlier blocked-preflight status above. It remained on `development`, used only the Testing project `wuotozejmcgnqclsdufx`, and used ordinary synthetic authenticated owners. The user supplied the preflight evidence for this acceptance window: 15 migration records, 42/42 RLS-enabled tables, 42/42 table permission contracts, and 18/18 runtime RPC permissions. The narrowed runtime credential cannot independently verify catalog ACLs. The recorded migration mapping remains `20261204064939 phase11_service_role_least_privilege_reconciliation`; no migration was applied.

| Acceptance area | Actual result |
|---|---|
| Application target and mock safety | Local application bound to `http://127.0.0.1:3018`; process reported `APP_TARGET=Testing`, exact Testing host, `AI_ENABLED=false`, deterministic mock gate enabled, provider keys cleared, and no administrator credential in the app process. Browser requests were confined to the local app and Testing Supabase host; no external provider calls were observed. |
| Authentication/materials | Both synthetic owners authenticated; signed-out protected routes redirected. Owner B created a synthetic subject and text material through the app. File upload was not exercised. |
| Custom Review and PRC TOS | Both generations passed through the authenticated app using deterministic `test-mock`; the PRC mapping/allocation was read in owner scope. No official reference records were changed. |
| Learning and Exam modes | Learning autosave, response clearing, progress behavior, and resume passed. Exam answer-key access was denied (403) before submission, and answer/correctness feedback stayed hidden until submission. |
| Essays and mistake review | Pending essay evaluation remained unscored (`overall_score = NULL`, one pending evaluation); deterministic mock evaluation completed after request, and an incorrect objective response was added to mistake review. |
| Adaptive analytics | Accuracy (0/5), low mastery, weak-area display, and easy difficulty rendered. **Smart Review failed:** no recommendation was created after five incorrect objective answers. Source trace confirms `materializePhase9Attempt` calls `refresh_phase9_smart_review` before inserting mastery snapshots, while the refresh derives recommendations from those snapshots. Correct locally and revalidate; do not broaden permissions. |
| Repetition and study planning | Five repetition items were scheduled for the next day and displayed as upcoming. A study plan and ten daily rows persisted; one day was completed. Repetition completion was not attempted because no item was due. |
| Owner isolation and preservation | Owner A could not access Owner B's run records. All 24 recorded Owner A baseline tables remained unchanged. |
| Expiration | Not run; no timer was modified. |
| Cleanup and quota | No quota limit/configuration, ACL, RLS policy, or migration changed. Two mock usage records and other synthetic run records remain. Exact-ID cleanup SQL is prepared in the private run folder but was not executed, pending authorized-owner review/approval. No temporary quota adjustment was made; the synthetic Auth accounts pre-existed the run and were not deleted. |

**Scenario totals:** **9 passed, 1 failed, 0 skipped, 1 unexecuted** across the 11 ordinary-user checklist scenarios. The failure is Smart Review within analytics/adaptive learning; expiration is unexecuted. The privileged 34-case Playwright suite was not run against Testing, as required. Detailed run-scoped IDs and the proposed cleanup SQL are held outside the repository in the local Copilot session folder; no credentials or user data were added to repository files.

**Final Phase 11 Testing acceptance verdict: PARTIAL / NOT READY FOR SIGN-OFF.** Resolve and retest the Smart Review defect, obtain authorized owner review/execution of exact-ID cleanup, and decide whether to run expiration, file-upload, and due-repetition subtests. Testing permissions and migration history remain unchanged; Production was not accessed. Production remains **NOT READY**. Phases 12–15 have not started.

## Phase 11 targeted acceptance defect resolution — 2026-12-04

The reported ordering diagnosis was confirmed in [`materializePhase9Attempt`](../src/lib/analytics/materialize.ts): it previously called `refresh_phase9_smart_review` before the `mastery_snapshots` upsert, while the RPC selects the newest mastery snapshot to determine weak-subject eligibility. On a first qualifying finalized attempt, the RPC therefore could not see the snapshot just being materialized. The call now follows a successful snapshot upsert; an upsert error returns before Smart Review refresh is attempted.

| Validation | Actual result |
|---|---|
| Materialization unit regressions | **2 passed, 0 failed.** A first five-attempt low-subject fixture produces a qualifying snapshot before the refresh call; a forced snapshot-write failure prevents refresh. |
| Local PostgreSQL regression | **Passed** on the explicitly named disposable local database `supabase_db_crimprep-p11-20880fed9979`, `AI_ENABLED=false`. A four-attempt insufficient snapshot produced no weak-subject recommendation; a first qualifying five-attempt snapshot produced one; repeated refreshes retained exactly one. |
| Controlled exam expiration | **Passed locally.** The 59-second duration was rejected by the existing minimum; a 60-second exam rejected early forced expiration, then finalized as `expired` / `time_expired` after its server-side deadline. No timer row was edited. |
| Disposable DB preservation | Preflight/postflight remained at **14 migration records**, **42/42 RLS-enabled tables**, and **zero** residual `phase11-targeted-*` Auth fixtures. All new DB fixtures ran in a transaction and rolled back. |
| Cleanup guard negative test | The revised exact-ID SQL was pointed only at the disposable local DB; its preflight rejected the absent Testing run records (`expected 1, found 0`) before reaching any `DELETE`. Local checks confirmed no run user or attempt residue. This was a fail-closed guard test, not cleanup execution. |
| TypeScript validation | `npm run typecheck` passed. No dependency, migration, permission, or quota change was made. |

### Exact-ID cleanup review and safety gates

The private run cleanup SQL now has transaction-local fail-fast population checks before any delete. The recorded Owner B pre-run `difficulty_preferences` count was zero and the run manifest records one preference with `recommended_difficulty = 'easy'` and no override. Its delete predicate now requires all three values (owner ID, `easy`, and null override), and the postflight requires no Owner B preference to remain. It will not delete a changed or unrelated preference; a mismatch aborts the transaction.

The cleanup preflight verifies the expected run counts for assessment rows, answer-key snapshots, generated questions and their seven cascading generated answers, session/job/material/plan rows, and related analytics and usage records. It also checks for zero repetition-cycle rows, topics, material sections, and Smart Review recommendations that could otherwise be affected by cascades. The deletion order explicitly removes attempt/question children, repetition rows, review-session children, material mappings/chunks, and study-plan days before their parents. The local FK inventory confirms attempt-to-question/timer/summary and question-to-response/score/evaluation/event/mistake cascades; attempt-question-to-repetition source `SET NULL`; job-to-generated-question cascade and usage/cache/provider `SET NULL`; generated-question-to-answer cascade and Smart Review `SET NULL`; review-session-to-job/attempt/question/source/TOS/recommendation cascades; material-to-chunk/section/mapping cascade and source `SET NULL`; plan-to-day and repetition-item-to-cycle cascades; and subject-to-topic cascade/restrict behavior. The exact child populations are preflighted before cleanup; existing Auth accounts are not deleted.

No Testing cleanup or retest was performed. The prior Testing diagnostic records are preserved. The guarded cleanup SQL remains a proposal and must not be executed until separately approved by an authorized Testing owner after rechecking the target and exact counts.

### Separate Testing retest approval plan

After an authorized Testing operator separately approves a bounded run, repeat only the failed Smart Review acceptance path with a **new run ID and new synthetic assessment records**: keep `AI_ENABLED=false`, use deterministic mocks, confirm five finalized objective attempts for one subject, and verify one owner-scoped pending recommendation appears after snapshot persistence. Refresh/materialize again and verify it remains a single recommendation. Confirm no real-provider request, cross-owner visibility, quota/configuration change, migration, or permission change. Preserve all prior diagnostic rows; do not clean them as part of this retest. Submit the updated cleanup SQL for a separate, explicit cleanup approval.

**Current verdict: LOCAL DEFECT REGRESSION PASS; TESTING RETEST AND CLEANUP STILL REQUIRE SEPARATE APPROVAL.** Phase 11 Testing acceptance remains partial/not ready for sign-off until the targeted Testing retest is reviewed and completed. No Testing or Production write, migration, deployment, or cleanup occurred. Phases 12–15 have not started.

## Phase 11 final Testing retest — 2026-12-04

The approved retest was attempted through the localhost application using the ordinary synthetic Owner B account and the existing ready Custom Review. The application was bound to `127.0.0.1:3018`, pointed only at Testing project `wuotozejmcgnqclsdufx`, and ran with `AI_ENABLED=false`; provider and administrator variables were blank in the application process. The provider key present in a local environment file was not inherited by the app process, and no generation or provider call was made.

| Retest check | Actual result |
|---|---|
| Target, branch, and mock-only setup | **Passed.** `development`; exact Testing host and project reference; `AI_ENABLED=false`; application bound to loopback; no administrator credential in the app/browser process. |
| Synthetic owner authentication and fixture | **Passed.** Owner B authenticated and the ready synthetic Custom Review displayed five multiple-response questions and one essay. No material generation or quota operation was requested. |
| Learning Mode start | **Failed / blocked.** Three normal application start attempts returned PostgreSQL `42501`: `permission denied for function start_assessment_attempt`. The local reviewed migration names this RPC among the 18 runtime RPCs, but Testing denied its execution through the configured service-role runtime credential. No grant was added and no alternate credential was used. |
| Testing record preservation | **Passed.** Owner-scoped postflight reads found the original two attempts, 12 attempt questions, seven responses, five objective scores, five learning events, three mastery snapshots, zero pending Smart Review recommendations, five spaced-repetition items, one existing generation job, and the difficulty preference (`easy`, no override, sample count 5) unchanged. No new attempt or test record was created. |
| Immediate Smart Review and duplicate check | **Unexecuted.** Blocked because the assessment attempt could not be started. The previous local ordering/deduplication regressions remain prior evidence; they were not repeated in this Testing retest. |
| Normal Exam Mode expiration | **Unexecuted.** Blocked by the same attempt-start permission denial. No remote timer was edited. The earlier disposable-local 60-second expiration test remains historical local evidence, not a Testing result. |
| Cleanup | **Not run.** This retest created no records, so there are no new IDs to add to the exact-ID cleanup scope. The previous guarded cleanup SQL remains unexecuted and separately approval-gated. |

**Retest counts:** 3 passed, 1 failed/blocked, 0 skipped, 2 unexecuted. These counts cover this targeted retest only; the previous nine successful Testing acceptance scenarios are preserved as prior evidence and were not rerun. The 34-case privileged browser suite was not run.

The denial is a Testing-side effective-permission blocker that conflicts with the earlier reported 18/18 runtime RPC contract. An authorized Testing database owner must independently verify the exact function signature and effective `EXECUTE` permission for the reviewed runtime role, then separately approve any narrowly scoped correction. Do not broaden runtime permissions or attempt cleanup as part of this retest.

See the [targeted retest evidence](./phase11/testing-retest-20261204.md), [run manifest](./phase11/testing-retest-20261204-manifest.json), and [retest cleanup note](./phase11/testing-retest-20261204-cleanup.sql). No source file, Testing permission, quota, migration, or Production resource was changed by this retest. **Phase 11 Testing acceptance remains BLOCKED / NOT READY FOR SIGN-OFF; Production remains NOT READY.** Phases 12–15 have not started.

## Phase 11 runtime authorization correction — 2026-12-04

The assessment action already authenticated the owner, checked ownership of the review session with the cookie-bound client, and dispatched `start_assessment_attempt` through `context.trusted`. The trust-boundary defect was in client construction: the service-role client used the SSR client factory. Supabase documents that a session token can take precedence over a service-role key in the `Authorization` header. The failed Testing request did not record its effective JWT role, so that historical role cannot be independently established from the available evidence.

`createTrustedServerClient()` now uses the server-only `@supabase/supabase-js` client with session persistence, auto-refresh, and URL session detection disabled. The user-facing `createClient()` remains cookie-backed. The action still derives `p_owner_id` from `getAuthenticatedUser()` and verifies the review session is owned by that user before making the trusted RPC call. No database grants, RLS, migrations, or credentials were changed.

| Validation | Actual result |
|---|---|
| Authorization client regression | **Passed.** With an authenticated cookie present in the SSR client, the separate trusted RPC request used JWT role `service_role` and sent no cookie. The test did not print a token or authorization header. |
| Assessment action regression | **Passed.** The action owner-checked the review session through the authenticated client and invoked `start_assessment_attempt` through the trusted client using that authenticated owner ID. |
| Disposable local Learning Mode browser regression | **1 passed, 0 failed.** The existing authenticated Learning Mode flow completed immediate feedback, autosave, response clearing, and attempt resumption through the application server action. The RPC returned successfully on the disposable local database. |
| Local database and AI postflight | **Passed.** The database retained 14 migration records, 42/42 RLS-enabled tables, and quota limits 20/5; run-scoped synthetic users were cleaned. `AI_ENABLED=false`; deterministic mock mode only. |
| Testing / Production | **Not accessed.** No remote retest, write, migration, cleanup, provider call, or Production operation occurred. The prior diagnostic records and guarded cleanup SQL remain unchanged. |

The previous successful Testing scenarios remain historical evidence and were not repeated. The new local browser regression specifically covers the normal authenticated application action; it is not being counted as Testing acceptance evidence. The next Testing retest is prepared but requires separate approval: use a fresh bounded run with an ordinary synthetic owner and the existing ready fixture; start Learning Mode through the application; then, if it starts successfully, verify Smart Review appears after mastery persistence and remains deduplicated on repeat materialization. Exercise Exam Mode expiration only through normal application timing; do not edit remote timers, and mark it unexecuted if waiting for the configured deadline is impractical. Preserve all prior diagnostic rows. Do not execute cleanup SQL without its separate approval. Keep `AI_ENABLED=false`, deterministic mocks, provider/admin credentials out of the app/browser process, and do not alter timers or permissions.

The earlier successful Testing report and the failing retest both describe a localhost application aimed at the exact Testing endpoint, synthetic authenticated owners, `AI_ENABLED=false`, and deterministic mocks. The earlier report records successful Learning autosave/resumption but did not capture the effective JWT role for that RPC. Separate test-admin calls used to provision/verify fixtures are not evidence of the application's bearer role. Thus no documented endpoint or AI-setting difference explains the failure; the prior pass does not establish which role the failed request actually used.

**Current verdict: LOCAL AUTHORIZATION REGRESSION PASS; TESTING RETEST STILL REQUIRES SEPARATE APPROVAL.** Phase 11 Testing acceptance remains **BLOCKED / NOT READY FOR SIGN-OFF** until the approved Testing retest is completed. Production remains **NOT READY**. Phases 12–15 have not started.

## Phase 11 final acceptance closure update — 2026-12-04

### Testing acceptance reported by the operator

The operator reports successful manual Testing acceptance for Learning Mode, Exam Mode, scoring, adaptive analytics, Smart Review generation, and automatic exam expiration. Independent read-only Testing verification reported:

| Evidence | Reported result |
|---|---|
| Final assessment state | `expired`, submission reason `time_expired` |
| Configured Exam Mode duration | 900 seconds |
| Deadline-to-finalization delay | 42.43 seconds |
| Response rows after the deadline | 0 |
| Pending Smart Review recommendations | 1 |

These are operator-provided Testing results; this follow-up made no Testing or Production connection. A successful Learning Mode start is evidence that the trusted start RPC path passed its `service_role` guard, but no bearer token or role claim was captured directly. The earlier Testing `42501` failure remains historical and was not retried.

### Local deadline regression and delay investigation

The observed 42.43-second delay is the difference between the stored deadline and finalization time; it does not demonstrate that post-deadline answers were accepted. The inspected player checks the deadline on a one-second browser interval and submits when the countdown reaches zero. The database RPCs independently compare `deadline_at` to `clock_timestamp()`. Finalization occurs when the application sends a submit or save request; the inspected path does not include an autonomous server-side timer worker. Background-tab throttling, device scheduling, request transit, or server-action latency are possible contributors, but the available timestamps do not isolate the cause.

The rollback-only PostgreSQL regression was extended and run against the disposable local database `supabase_db_crimprep-p11-20880fed9979` with `AI_ENABLED=false`:

| Assertion | Actual result |
|---|---|
| Forced expiration before the 60-second deadline | Rejected as `deadline_not_reached` |
| Response save after the deadline | Rejected as `deadline_expired`; attempt finalized |
| Response rows after late save | 0 |
| Repeated finalization | Idempotent; attempt remained `expired` / `time_expired` |
| Smart Review threshold and duplicate assertions bundled in the rollback-only harness | Fewer than five attempts produced none; the first qualifying low snapshot produced one; repeated refreshes left exactly one |
| Local database postflight | 14 migrations, 42/42 RLS-enabled tables, zero targeted synthetic Auth rows, quota 20/5 with 60-minute window and 10-minute reservation timeout |

All regression data was inside a transaction and rolled back. The test verifies enforcement when a request arrives after the deadline; it does not explain the remote 42.43-second scheduling/transport delay.

### Evidence reviewed without repeating broader tests

- **Changed-answer persistence:** the previously passing Phase 8 Learning Mode browser test saves a response, changes it, reloads the attempt, and verifies the latest response resumes. No retest was needed.
- **Smart Review duplicate prevention:** prior local rollback-only evidence verified one recommendation after repeated refreshes; the focused rollback-only harness above also passed this assertion. The operator-reported Testing read-only check independently found one pending recommendation.
- **Assessment button alignment:** the targeted Assessment Modes correction is recorded as implemented; its focused component test passed 1/1. No assessment logic or authorization code changed in this closure.
- **Chart styling** and **spaced-repetition presentation** remain recorded UI enhancement items. They are outside this targeted closure; no broader redesign began.

### Preservation, cleanup, and remaining blockers

No remote records were changed or cleaned in this follow-up. The owner's personal account and records are explicitly excluded from synthetic cleanup. Existing exact-ID synthetic cleanup evidence remains separate and unexecuted pending authorized-owner review and approval; no personal account ID is added to it.

**Remaining:** the cause and acceptable bound for the 42.43-second finalization delay are not established by the available telemetry. If a strict finalization-latency target is required, collect client timer-fire, submit-request, RPC-arrival, and database-finalization timestamps in a future approved test. Review and separately approve any synthetic cleanup before execution. The delay investigation and UI enhancement items do not authorize a Phase 12 start.

**Current Phase 11 result:** the reported manual assessment scenarios passed, and local server-side deadline enforcement passed. This update records no Testing/Production write, migration, permission change, cleanup, or provider call. `AI_ENABLED=false`; branch remains `development`; Phase 12 has not started.
