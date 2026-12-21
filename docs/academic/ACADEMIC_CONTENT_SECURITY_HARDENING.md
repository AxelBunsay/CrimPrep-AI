# Academic Content Security Hardening

**Status: the four integration safeguards below remain implemented and verified; current regression evidence is 307 unit tests plus isolated lesson-workflow SQL/browser acceptance.** The 37 academic drafts remain unimported and unapproved. Academic approval and publication remain separate gates.

## Scope and safety

- Branch: `development`.
- The committed 48-migration history is preserved. One additive migration, `202612180001_academic_content_security_hardening.sql`, brings the working migration inventory to 49.
- No restored learner database, original compromised instance, production database, or other existing Supabase project was queried or changed.
- No migration was applied to any existing/restored database. A new disposable database replayed all 49 SQL migration files, including `202612180001`. Its synthetic test records were created inside a rolled-back transaction. No academic drafts, permanent question rows, reviewer assignments, learner data, or external AI requests were created.
- Test application requests used only `http://127.0.0.1:58211`, whose disposable stack was stopped; the browser smoke tests did not reach a database.

## Safeguards implemented

### 1. Immutable lesson revisions and assessment snapshots

The new database trigger rejects updates or deletes to a published `lesson_revisions` row. A content correction must be represented as a new revision, leaving prior source snapshots available to existing learner work.

Both lesson-practice RPCs now require a published, verified lesson in a published module and select the revision whose version equals `learning_lessons.source_version`. They create questions from that revision's `content_snapshot.knowledge_checks`, rather than the mutable `learning_lessons.knowledge_checks` field. The server-side practice fallback and lesson flashcard action use the same current-revision rule. Existing attempts, scores, feedback, and learner progress were not rewritten.

### 2. Adaptive review eligibility

The adaptive bundle includes lesson recommendations only when the lesson is published and verified, its module is published, and the exact `source_version` revision is published. Lesson-linked flashcards are included only while their recorded lesson revision remains eligible. Ineligible cards and historical review evidence are retained in storage; they are excluded from new adaptive recommendations.

### 3. Review Studio provenance

Before saving a draft, the server action resolves each submitted lesson, module, coverage area, and Smart Note against authenticated reads. It fails closed for unknown or unavailable identifiers, requires exact current published lesson revisions, and restricts Smart Notes to the owner and approved revisions. It no longer unions submitted lesson IDs directly into trusted provenance.

The database trigger independently verifies that a new lesson-source row belongs to its review-session owner, references a published/verified lesson in a published module and the current published revision, and that any lesson/revision/version IDs in the submitted snapshot match the referenced rows. This protects trusted server writes from forged or mismatched provenance.

### 4. Author-reviewer separation

`question_quality_versions.author_id` records authorship for new original and synthetic versions. The author is immutable after insertion. New non-legacy rows without an author are rejected. The server action prevents an author from approving or publishing their own version, and the transition RPC/database trigger repeat this check independently.

Existing legacy rows are left untouched and their author is not guessed. Legacy rows without known attribution cannot transition to approved or published until an authorized process establishes their author. This may temporarily block some existing review-ready candidates; it is preferable to silently assigning false authorship.

The original-question import script now requires an explicit existing `ACADEMIC_DRAFT_AUTHOR_ID` and does not infer one. No import script was executed.

## Regression coverage

`tests/unit/academic-content-security.test.ts` covers accepted current revisions, inactive/unverified modules and lessons, stale revisions, unknown/forged required IDs, independent versus self/unknown reviewer identity, immutable-revision and provenance guard contracts, and use of revision snapshots in practice and flashcard actions. Existing synthetic reviewer fixtures now identify an author distinct from the synthetic reviewer where the test exercises approval.

Three reproducible SQL integration scripts under `tests/integration/academic-content-*.sql` run in rolled-back transactions. They verify published revision immutability, generated practice and submitted assessment history after source deactivation, forged/mismatched/inactive provenance rejection, new and legacy author attribution rules, independent versus self review, adaptive lesson and flashcard eligibility, RPC grants, and public-table RLS. HTTP checks additionally exercised registration, password login, practice, cross-account RLS, reviewer self-assignment denial, forged provenance rejection, and private Storage owner access and cross-account denial.

## Verification results

| Check | Result | Evidence |
|---|---|---|
| Vitest | **PASS** | 303 tests passed across 40 files; this includes the prior 297-test baseline plus six new tests. |
| TypeScript | **PASS** | `npm run typecheck`. |
| ESLint | **PASS with existing warnings** | Zero errors; four pre-existing unused-symbol warnings in `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`. |
| Production build | **PASS** | Next.js 16.5.0 compiled and generated all 31 routes. Build-generated `next-env.d.ts` changes were restored to the exact pre-build user state. |
| Public browser smoke | **PASS after targeted retry** | Initial run: 6/7 passed; one timed out at 30 seconds while showing the expected login page. That protected-route test passed on retry with a 60-second limit (24.5 seconds). The app used port `3001` and a stopped disposable API URL. |
| Current Vitest rerun | **PASS** | 303/303 tests across 40 files. No application code changed during this continuation. |
| SQL integration | **PASS** | Three rollback scripts passed: revision and historical attempt integrity; author/reviewer and legacy attribution; adaptive lesson and flashcard eligibility. |
| HTTP authorization | **PASS** | Auth signup/login, published lesson read and practice, cross-account session isolation, forged provenance rejection (`P0001`), and reviewer self-assignment denial (403). |
| Private Storage | **PASS** | Owner upload/read of a synthetic PDF succeeded. Cross-account read returned `NoSuchKey`; bucket remained private. |
| Loopback isolation | **PASS** | Five inspected Docker bindings were `127.0.0.1:58320`–`58324`; no wildcard IPv4/IPv6 published port. |
| Migration ledger/RLS | **PASS** | CLI 3.6.0 applied all 49 files to the disposable database; 49 ledger entries, 100 RLS policies, 0 public tables without RLS, 114 clean-install lessons/revisions, 0 approved/published question rows. |

### Disposable stack attempts

1. Supabase CLI 3.6.0 with a new isolated project stopped during clean replay at historical migration `202612040004_phase10_rls_auto_enable_grants.sql`: PostgreSQL error `42883`, `function public.rls_auto_enable() does not exist`. This is a pre-existing fresh-replay prerequisite documented in the repository. The documented local-only bootstrap is [rls-auto-enable-bootstrap.proposed.sql](../phase11/rls-auto-enable-bootstrap.proposed.sql); it was not applied during this run.
2. A second fresh project was started with automatic migration and seed application disabled. Despite a dedicated bridge configured with `com.docker.network.bridge.host_binding_ipv4=127.0.0.1` and `--network-id`, the installed CLI published Kong (`58211`), PostgreSQL (`58212`), and Inbucket (`58214`) on `0.0.0.0` and IPv6 wildcard addresses. That project was stopped immediately. No migration, bootstrap, SQL query, synthetic account, or application test was run against it. The host firewall and inbound connection history were not assessed, so this report does not claim that no inbound connection occurred. The project had no application schema/data; its generated API credentials were not retrieved or displayed.

These attempts do not establish database acceptance. The official [Supabase local development guide](https://supabase.com/docs/guides/local-development) describes the loopback-bound Docker-network procedure; the installed CLI's observed bindings did not satisfy it here.

### Completed isolated database replay and API checks

The historical failure is a platform prerequisite: migration `202612040004` revokes grants on `public.rls_auto_enable()` but no repository migration creates that function. A plain PostgreSQL image also lacks the Supabase `storage.buckets` platform schema required by migration `202612020002`. A read-only copy of the prior disposable platform database volume supplied the required platform schema in a new volume. Its empty public application schema and absent migration ledger/function were checked first. The documented guarded local bootstrap was then applied only to the new copy, followed by all 49 SQL files in filename order. No historical file was edited.

The continuation used a new independent database volume copied read-only from the stopped disposable platform volume. A dedicated Docker network published PostgreSQL, PostgREST, Auth, Storage, and Kong only to `127.0.0.1:58320`–`58324`. Docker inspection showed no IPv4 or IPv6 wildcard host binding. Database role passwords and the JWT secret were independently generated; protected DPAPI files outside Git held the temporary values. The old disposable volume was not modified.

The cloned platform database had zero public application tables and no migration ledger. The guarded local bootstrap created the missing `public.rls_auto_enable()` prerequisite. CLI 3.6.0 then ran `migration up --remote=postgresql://postgres@127.0.0.1:58320/postgres --include-all --yes` with the password in `PGPASSWORD`, applying all 49 files and recording 49 ledger entries. It did not print the password. No committed migration was changed.

The direct SQL tests used transaction rollback. Normal synthetic registration and login through Auth produced tokens accepted by PostgREST. A learner could create and read a lesson-practice session; another learner could not read that session. A forged lesson snapshot sent directly to PostgREST failed with `P0001`. Direct reviewer self-assignment returned HTTP 403. Storage accepted an owner PDF upload/read to the private `review-materials` bucket; the other learner received `NoSuchKey`. A temporary Kong gateway required an API key and routed Auth, REST, and Storage successfully through one loopback URL. No external AI provider was enabled.

This isolated run verifies clean-install compatibility and synthetic authorization. It does not migrate or compare actual restored learner records, and it does not constitute academic approval of question content. No independent outbound-network traffic capture was performed.

### Temporary resource cleanup verified

Automatic approval review initially rejected agent cleanup with `CreateProcess ... rejected: blocked by policy`. The operator subsequently removed the disposable resources using the guarded procedure. Independent verification in Docker context `desktop-linux` found **zero** `20261219h` containers, **zero** matching volumes, **zero** matching networks, no staging directory at `%LOCALAPPDATA%\CrimPrepAI\Testing\AcademicHardening-20261219h`, and **zero** listeners on ports `58320`–`58324`. The removed staging directory had contained DPAPI-encrypted test credentials and a disposable Kong configuration with test API keys; none was inside Git.

The five containers, networks, and volumes from earlier disposable SQL attempts (`20261219c` through `20261219g`) had already been removed. The separate earlier `20261218b` platform volumes were outside this cleanup scope.

## Migration and operator requirements

The local integration checks above passed. The following remain separate release or academic gates:

- qualified academic review and resolution of documented PRC source discrepancies before any draft content is approved or published;
- a separate migration/rollback rehearsal against a disposable copy of real learner data before changing the secured restored environment;
- the broader production release gates documented elsewhere in the repository.

The restored learner database and its 48-version ledger remained outside this work. Its records, policies, and Storage objects were not queried or modified.

## Original hardening readiness decision (49-migration run)

**GO for tested local database security behavior at that stage.** The 49-migration replay, RLS inventory, SQL safeguards, Auth/API/Storage authorization, 303-test application regression baseline, and that stage's disposable-resource cleanup passed. Academic draft publication and production deployment remained separate NO-GO gates pending qualified review, real-data rehearsal, and broader release requirements. External AI remained disabled. No merge or deployment was performed in that verification run.

## Subsequent isolated verification and lesson lifecycle extension (2026-12-21)

The four safeguards described above are present in the committed `202612180001_academic_content_security_hardening.sql` migration and the related application code. No reimplementation of those safeguards was necessary. A separate additive lesson-specific workflow migration, `202612200001_lesson_academic_review_workflow.sql`, is currently staged on `development`; it adds version-bound lesson submissions, independent reviewer assignment/decisions, audit events, and authorized publication. It does not import or publish any of the 37 academic drafts.

The isolated local test database had the previous 49-version baseline plus the lesson workflow migration (50 ledger entries) and 103 current RLS policies. The final additive migration was reapplied from its source SQL after targeted corrections. Synthetic rollback-only tests passed for author/reviewer/publisher separation, unassigned publisher queue visibility, reviewer isolation, draft invisibility, practice/flashcard/adaptive revision eligibility, comment/timestamp attribution, immutable review events, rejection of direct writes, stale state decisions, and approval invalidation when a newer content revision exists. The existing academic-content security and import-rehearsal SQL tests also passed against this disposable database.

Current application checks, reused for this continuation, are:

- Vitest: **307/307 passed across 41 files**, including the 303-test baseline and four new workflow tests.
- TypeScript: passed.
- ESLint: passed with zero errors and the same four existing warnings in `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`.
- Production build: passed.
- Browser: one authenticated synthetic author-to-publisher-to-reviewer workflow passed; seven public/authentication smoke checks passed.
- External AI remained disabled; no learner or production database was queried or changed.

**Lesson-review cleanup independently verified complete (2026-12-21).** Following operator cleanup, successful read-only Docker listings in context `desktop-linux` returned zero `crimprep-lesson-review-20261220a-*` containers (including stopped containers), zero `crimprep_lesson_review_20261220a_db` volumes, and zero `crimprep_lesson_review_20261220a_net` networks. `Test-Path` returned `False` for `%LOCALAPPDATA%\CrimPrepAI\Testing\LessonReview-20261220a`. The exact resource inventory and corrected historical guarded procedure remain in `LESSON_ACADEMIC_REVIEW_WORKFLOW.md`. This verification covers the separate `20261220a` stack; it does not rely on the earlier `20261219h` cleanup record.

**Closure verdict: GO for the local implementation checkpoint and targeted development commit.** The authorized commit scope is the ten previously staged lesson-workflow files plus this report. Unrelated changes remain excluded. The recorded 307/307 tests and other acceptance evidence above are preserved without unnecessary application-test reruns; closure edits are documentation-only. No learner database was queried or changed during closure. Push, merge, deployment, and real academic publication remain outside authorization. Real academic approval and production deployment remain NO-GO gates.
