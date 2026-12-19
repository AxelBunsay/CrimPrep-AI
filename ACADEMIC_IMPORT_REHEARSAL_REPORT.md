# Academic import rehearsal — 19 December 2026

**Status: partial technical acceptance; full academic lifecycle and resource closure NO-GO.** All fixtures were synthetic. No academic draft was imported or approved, no existing learner or production database was queried, and external AI remained disabled.

## Scope and isolated target

- Baseline: `development` at `8243392238d4864ab6b53b2ac9e5eb18bc0bb74c`. Unrelated local `AGENTS.md`, `next-env.d.ts`, `.vscode/`, Professional Ethics draft, and integration design changes were excluded from this work.
- Docker context: `desktop-linux`. A stopped prior **disposable platform** volume, `supabase_db_crimprep-academic-hardening-20261218b`, was copied read-only to a new `crimprep_import_20261219j_db` volume. Its source was not modified. The copy had zero public application relations, no migration ledger, `storage.buckets`, and no `public.rls_auto_enable()` or `ensure_rls` trigger.
- The guarded [local bootstrap](docs/phase11/rls-auto-enable-bootstrap.proposed.sql) supplied the missing historical prerequisite only in the copy. Supabase CLI 3.6.0 replayed all 49 repository migrations. The ledger exactly matched all 49 filename versions (including the two longer timestamp versions). There were 100 policies in all schemas, 92 in `public`, and zero public application tables without RLS.
- New resources were four containers (`crimprep-import-20261219j-{db,auth,rest,gateway}`), one volume (`crimprep_import_20261219j_db`), one network (`crimprep_import_20261219j_net`), and `%LOCALAPPDATA%\CrimPrepAI\Testing\AcademicImport-20261219j`. Independent database passwords and JWT/API keys were generated for this stack; protected values and the gateway file stayed outside Git. The official [Supabase self-hosted Docker configuration](https://github.com/supabase/supabase/blob/master/docker/docker-compose.yml) informed the Auth, PostgREST, and gateway setup.
- Docker inspection and a live host-listener check showed only `127.0.0.1:58420` (PostgreSQL), `58421` (gateway), `58422` (Auth), and `58423` (PostgREST). The final Playwright app also bound only `127.0.0.1:3001`. A preceding test run briefly used Next.js's default network binding on port 3001; `playwright.config.ts` now sets `-H 127.0.0.1`. No inbound-connection audit was performed for that brief earlier binding.
- Starting Docker Desktop automatically started pre-existing restored/recovery stacks. They were listed for resource isolation only; their databases, volumes, APIs, and configuration were not queried or changed.

## Synthetic import and lifecycle evidence

| Check | Result | Evidence and limit |
|---|---|---|
| Subject/topic, lesson, objective and competency links | **PASS for schema rehearsal** | `academic-import-rehearsal.sql` inserted a draft module and lesson under an existing subject/coverage area, linked a competency and version 1 revision, and retained an objective in the immutable snapshot. There is no dedicated persisted official-PRC-outcome association for imported lesson drafts; exact 146-outcome mapping remains a separate design gate. |
| Question, answer, rationale, provenance and author | **PASS for draft fields** | The transaction inserted a knowledge check, its draft mapping, an unverified synthetic reference, and a `question_quality_versions` draft with distinct synthetic author/reviewer IDs. The placeholder reference is not an academic citation. |
| Duplicate and error handling | **PARTIAL** | A second lesson with the same module/slug was rejected by the database unique constraint; the error was caught within the transaction. Published question fingerprints have a unique index, but draft question fingerprint deduplication is not enforced by an import workflow, because that workflow is not implemented. |
| Rollback and draft status | **PASS** | The new SQL integration script ran with `ON_ERROR_STOP=1` and rolled back. Post-run counts were zero synthetic lesson slugs and zero question versions. Its assertions verified draft module/lesson/revision/question status before rollback. |
| Learner exclusion | **PASS at RLS boundary** | As an authenticated synthetic learner, direct SQL found no imported draft lesson, revision, or question version. No draft was published to make a learner-visible test row. |
| Independent question review and synthetic publication | **PASS in rollback-only fixture** | Existing `academic-content-reviewer.sql` validated a synthetic question, rejected self-approval and unattributed legacy approval, then approved and published with a distinct synthetic reviewer inside a transaction that rolled back. This is technical state-machine evidence, not genuine academic approval or shared bank publication. |
| Reject and request-revision decisions | **BLOCKED in database lifecycle** | The new SQL test confirmed that `transition_question_quality` refuses both actions as `Invalid review action`. The offline worksheet accepts these decision values and binds them to hashes, but no database transition or lesson-specific academic review/approval record exists. |
| Stale decisions and published revision integrity | **PARTIAL** | Existing SQL suites exercise versioned question transitions and verify immutable published lesson revisions, exact revision-backed practice, and unchanged historical assessment snapshots after source deactivation. The four offline workflow tests reject stale content hashes. An outdated database reviewer decision was not separately exercised in this run. |
| Flashcard and adaptive eligibility | **PASS at SQL/unit level** | Existing adaptive SQL suite accepted an eligible lesson/card and excluded both after lesson deactivation. The existing security suite and unit baseline check revision-backed practice and flashcard source rules. A newly imported and academically approved lesson could not be exercised because the lesson approval gate does not exist. |

The disposable database ended testing with 49 migrations, 100 policies, six subjects, 37 areas, 74 competencies, 114 clean-install lessons, zero question versions, zero assessment attempts, and zero review sessions. Six synthetic Auth users from direct API diagnostics remained only in this disposable volume pending its removal.

## Actual API and browser checks

- Direct Auth signup and password login passed for two synthetic learners. Authenticated PostgREST read a published lesson. An owner progress row was visible to its owner and returned raw `[]` to the other learner. An initial PowerShell `@(...)` count misread the empty JSON array as one element; the raw response check resolved that test-harness error. The new API keys and password worked on the disposable stack; no old credential was used.
- Initial browser run: 7 public tests passed, one authenticated lesson test failed. The cause was an oversized `in.(114 module IDs)` catalog request: Kong logged `upstream sent too big header`, returned 502, and the loader treated the failed lesson response as an empty catalog, which redirected to a missing route. The application now batches module and lesson IDs in groups of 24. The authenticated browser test then passed registration → published lesson → lesson practice. The final loopback-only browser run passed **8/8** (seven public, one authenticated).
- The browser run reported pre-existing duplicate React keys for three PQF domain labels and a smooth-scroll warning on the lesson page. They did not fail this rehearsal; they remain separate UI follow-up findings.
- Private Storage was not started or tested. This rehearsal did not exercise a real draft-import endpoint, lesson approval, learner-visible synthetic publication, rejection/revision in the database, or a full browser reviewer workflow. None is represented as passed.

## Regression evidence

| Gate | Result |
|---|---|
| Vitest | **303/303 passing, 40 files**, after the catalog change. |
| Offline review workflow | **4/4 passing**; one in-memory synthetic rehearsal, zero database operations. |
| SQL/RLS integration | **4/4 scripts passing**: existing security, reviewer, adaptive suites and new import rehearsal. All ran in rollback-only transactions. |
| Auth/API | **PASS** for synthetic registration, login, published lesson read, owner access and cross-account denial. |
| Playwright | **8/8 passing** on the final run; one earlier failure led to the catalog fix. |
| TypeScript | **PASS** after the application and Playwright config changes. |
| ESLint | **0 errors, four existing unused-symbol warnings** in `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`. |
| Production build | **PASS**, Next.js 16.5.0 generated 31 routes after the catalog change. |
| Git diff | `git diff --check` passed before final report; repeat against staged work at closure. |

## Resource cleanup verified — 20 December 2026

The operator removed the four containers, the disposable database volume, the dedicated network, and the protected staging directory without errors. Independent verification in Docker context `desktop-linux` found **zero** matching containers, **zero** matching volumes, **zero** matching networks, `Test-Path` returned **False** for `%LOCALAPPDATA%\CrimPrepAI\Testing\AcademicImport-20261219j`, and there were **zero** host listeners on ports 58420–58423. The older platform source volume and restored/recovery stacks remain outside this cleanup and were not changed.

## Readiness decision

**GO** for the isolated synthetic database/import-boundary rehearsal and the verified catalog-query correction. **NO-GO** for full end-to-end academic content lifecycle acceptance, academic publication, and production use. Required next work: implement a version-bound lesson academic review and separate publisher gate; support reject/request-revision decisions in the database; provide an import validator with exact official outcome IDs, source and author evidence, duplicate checks and failure atomicity; then repeat synthetic browser/API tests including private Storage, reviewer workflow and learner-visible authorized publication. Qualified academic review of the real drafts remains mandatory and was not simulated. Resource cleanup is independently verified. The verified changes are staged for delivery to `development` only; no merge, publication, or deployment is included.
