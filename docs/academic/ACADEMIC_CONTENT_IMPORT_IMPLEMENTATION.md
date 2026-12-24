# Secure Academic Content Import Implementation

**Checkpoint:** 2026-12-22, development branch. **GO for the tested synthetic backend implementation; NO-GO for actual draft import, academic publication or deployment.** No commit or push performed.

## Implemented behavior

Additive migration `202612210001_academic_import_receipts.sql` adds immutable manifests, independent mapping/operator decisions, and transactional import receipts. All three tables enable RLS with no anonymous/authenticated grants or learner SELECT policies. Service-role-only RPCs check roles, actor scope and exact content hashes. Triggers reject direct insertions outside the controlled routines and reject updates/deletes of import evidence. The service role remains a trusted administrative boundary; this is not protection against a compromised service credential.

1. `register_academic_import` validates a strict, bounded manifest and records its author from the authenticated server action. The namespace/version key is globally unique. An exact retry by the same author returns the existing manifest; changed payload or author under the same key fails.
2. `decide_academic_import` requires a curator (`academic` scope) independent of the author, followed by a separate operator (`publisher` scope). Both decisions bind the exact server-calculated manifest hash and retain actor, substantive comment and timestamp. Synthetic scopes must match the manifest's synthetic owner. Mapping authorization is not lesson academic approval or publication.
3. `execute_academic_import` requires the author, matching hash and both independent decisions. It validates subject/coverage/module/lesson/revision chains, current predecessor version, namespaced outcome subject and edition, competency membership, verified source IDs, snapshot shape and formative answer keys. Unknown fields, unresolved decisions, malformed source hashes, missing references, stale predecessors and new-area/module operations fail closed.
4. Existing lessons receive a new draft revision and review record through the existing workflow RPC. Published lesson fields, current source_version and earlier revisions remain unchanged. New lessons are allowed only in an existing explicitly selected module, with draft/draft status and a new revision. An operator decision over the exact new-lesson destination is mandatory. New coverage areas and modules are unsupported and rejected.
5. Import creates no question-quality publication, academic approval, learner progress, assessment, flashcard or adaptive record. Formative checks remain inside draft snapshots. Source/competency/outcome evidence remains bound in the immutable manifest linked by the receipt to the exact review/revision. New lesson reference links are added as draft provenance; existing lesson mappings/references are not rewritten.
6. All entries in one manifest commit atomically. Any failure rolls back new lessons, references, revisions, review rows and receipts together; the earlier manifest and independent authorization records remain as audit evidence. Multiple manifests are separate transactions, not a whole-package atomic operation.

## Receipts, concurrency and retry behavior

Receipts use `(manifest_id, entry_key)` uniqueness and retain lesson/revision/review IDs, actor, snapshot SHA-256 and completion time. A second uniqueness constraint prevents repeated snapshot receipts for the same lesson. Registration serializes namespace/version; decision/import operations serialize a manifest; import execution takes an import-wide transaction lock plus destination lesson locks. The import-wide lock intentionally favors correctness over parallel throughput for this bounded administrative operation.

Before allocating versions, completed manifests return their existing receipt set. A missing/incomplete set fails closed. Unknown commit outcomes should be resolved by retrying the same manifest ID and hash, not registering a new package. Exact existing lesson snapshots are rejected; new lessons with an identical snapshot in the same coverage area are also rejected for curator reconciliation. Existing duplicate groups are never deleted, merged or rewritten.

Content SHA-256 calculation uses PostgreSQL JSONB text for server records. The review-packet file SHA-256 is retained as external provenance and is not interchangeable with the server manifest/snapshot hash. Registration does not prove that an external citation or file is academically correct; qualified curators must verify those sources and the supplied file digest.

## Server integration

- `src/lib/academic-import/manifest.ts`: strict Zod schemas, bounded entries/content, required provenance, explicit destinations, empty unresolved-decision list, valid answer keys.
- `src/app/actions/academic-import.ts`: authenticated registration, exact-payload reading, curator/operator decisions and execution. Actor/author identities come from authenticated context, never caller fields. Reads enforce workflow role, author ownership and synthetic scope; error responses omit raw database diagnostics.
- No general public upload route or new import UI was added. These server actions provide the integration surface for a subsequently authorized operator interface. The actual reconciliation proposal is intentionally not accepted directly: it has unresolved destinations, different proposal fields and execution disabled. No automatic translation/import of the 37 academic drafts exists.
- `scripts/security/verify-rls.mjs` now permits exactly the third named additive migration while retaining the pinned 48-file historical baseline and exact additional filenames. Database target guards were not relaxed or run against restored data.

## Isolated database evidence

Docker context: `desktop-linux`. Every task database used `public.ecr.aws/supabase/postgres:17.12.0.006`, an independent task-labelled volume, `--network none`, `listen_addresses=''`, and no published ports. Connections used `docker exec` and the container-local PostgreSQL socket. There was no API/Auth/gateway exposure or network path from these containers. The original, restored learner, recovery and production databases were not queried, mounted or modified.

The documented stopped disposable platform source volume `supabase_db_crimprep-academic-hardening-20261218b` was mounted read-only by an isolated copy helper; it had no running users. Only newly created destination volumes were writable. Each fresh target was checked for zero public application tables, and the first target confirmed the required Storage platform schema and absent ledger. The existing local-only `rls-auto-enable-bootstrap.proposed.sql` supplied the historical prerequisite in these copies. No historical migration was edited.

The first replay failed in the library seed statement because Python's Windows default encoding sent a smart apostrophe as a non-UTF-8 byte. Previously completed statements were inspected (6 areas, 6 modules, zero lessons). Only the remaining seed statement and subsequent work were resumed using explicit UTF-8. Later fresh copies replayed every migration in order using UTF-8 and per-file transactions, eliminating reliance on that partially completed attempt. The **final source replay passed all 51 files**, with its migration ledger exactly equal to repository versions. The local runner inserted ledger entries in the same transaction as each SQL file; this was direct PostgreSQL replay, not a Supabase CLI replay claim.

Early targeted runs also exposed an ambiguous PL/pgSQL alias, a SELECT FOR UPDATE privilege mismatch and a test inventory query that included indexes. Corrections used unambiguous aliases, transaction advisory locks without granting mutable manifest access, and relkind filtering for table RLS. A final review added outcome-prefix/destination-subject validation. The final SQL and tests were replayed and passed after these corrections.

## Actual verification results

| Check | Result | Evidence |
|---|---|---|
| Full Vitest | PASS | **317/317, 42 files**, 37.05 seconds; prior 307 tests plus 10 import tests. |
| Initial Vitest run | Corrected failure | 314/315 passed before two read-authorization tests were added; the sole failure was the verifier's old exact migration allow-list. The final run above includes its correction without weakening the test. |
| TypeScript | PASS | `npm run typecheck`. |
| ESLint | PASS with existing warnings | 0 errors; four existing unused-symbol warnings in `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`. |
| Production build | PASS | Next.js 16.5.0; compile 3.8s, TypeScript 10.0s, static generation 2.2s; 32 pages generated. These are reported phase timings, not a comparative performance benchmark. |
| Browser smoke | PASS | 7/7 Chromium public/auth-route/responsive checks, 1.1 minutes, loopback app port 3001. |
| Final migration replay | PASS | All 51 files, exact ledger match, documented bootstrap, final source with subject-prefix guard. |
| Import SQL integration | PASS | Success; exact retries; conflicting payload; missing decisions; self-decision; wrong actor/hash; unresolved mappings; forged coverage; disallowed new area; stale predecessor; invalid source; cross-subject outcome; duplicate snapshot; failure after first entry; immutable receipts; draft invisibility; direct authenticated privilege denial. |
| Publication/progress preservation | PASS | Exact published lesson row unchanged, current version unchanged, new revision draft; existing synthetic progress row unchanged. |
| Existing SQL regressions | PASS | `lesson-academic-review-workflow.sql`, `academic-content-security.sql`, and `academic-import-rehearsal.sql`, each rollback-only. Includes existing practice/flashcard/adaptive and assessment-history safeguards. |
| Concurrent import | PASS | Two independent PostgreSQL client sessions executing the same approved synthetic manifest returned identical receipt IDs; exactly one receipt/imported revision. Repeated against final SQL. |
| RLS | PASS | Three import tables have RLS; ordinary learners cannot select import evidence or execute import RPCs, and cannot see imported draft lessons/revisions. |
| Documentation/Git integrity | PASS | UTF-8, new-file whitespace, credential-pattern scan and `git diff --check`; nothing staged. |

Build and smoke processes overrode Supabase settings with a non-serving loopback URL and synthetic placeholder keys. External AI flags were false. No live provider request or restored-database connection was used for these checks. The browser smoke suite does not establish an authenticated import UI workflow; authenticated action behavior was unit-tested and database roles were tested directly with real PostgreSQL permissions. No HTTP PostgREST import rehearsal was performed.

Unit tests mock authenticated actors and RPC failures; SQL tests exercise real transactions, triggers and privileges. These are separate evidence types. All four SQL files passed after the last database correction. The final SQL-only outcome guard did not change application code; the already-passing application checks were reused.

## Test resource cleanup

Guarded cleanup verified task labels, full container IDs, exclusive volume users, exact mounts and absent port bindings before stopping/removing only these task resources:

| Container | Volume |
|---|---|
| `crimprep-import-20261221a-db` | `crimprep_import_20261221a_db` |
| `crimprep-import-20261221a-replay` | `crimprep_import_20261221a_replay_db` |
| `crimprep-import-20261221a-final` | `crimprep_import_20261221a_final_db` |

Final checks found **zero task containers, including copy helpers, and zero task-labelled volumes**. No task network or provisioning/staging directory was created. Copy helpers used network none and were automatically removed. The original disposable platform source volume was retained. The concurrency fixtures were committed only in a disposable target and disappeared with its verified volume removal. Rollback-only tests left zero import receipts before the concurrency fixture. The browser test server stopped; port 3001 had no listener. No execution restriction was bypassed and no operator cleanup remains pending.

`next-env.d.ts` was changed by the smoke server to development type paths and restored to its exact pre-task tracked contents. Existing AGENTS.md changes and unrelated untracked documents/settings were preserved. Generated build/test artifacts remain ignored and unstaged.

## Migration requirements and remaining approval gates

The previously inspected restored database has 48 migrations. It needs separate authorization and rehearsal for `202612180001`, `202612200001`, and this proposed `202612210001` before this importer can be used there. This phase applied them only to disposable platform copies. Do not replay historical migrations or automatically apply bootstrap to restored data.

All 37 actual topic drafts remain unimported. All 40 existing identical snapshot groups and five proposed coverage areas remain unchanged. Required before any real import:

1. Qualified curator resolves exact lesson/module destinations, component boundaries, duplicate treatment, edition-bound outcomes, claim-source references and the outstanding PRC discrepancies. No unresolved manifest entry is accepted.
2. Operator explicitly authorizes any new lesson structure and the actual import manifest after backup/restore rehearsal and learner-preservation acceptance. New coverage/module creation requires separate implementation and authorization; it is blocked here.
3. Real author, curator and operator roles must be explicitly provisioned. Synthetic test decisions are not academic approvals and must never be transferred.
4. A complete source-claim/objective mapping adapter and operator UI may be added under separate scope. This implementation retains selected mapping evidence in manifests; it does not automatically rewrite existing competency mappings or turn formative checks into published bank items.
5. Each imported draft still requires the independent lesson review lifecycle and separate publication authorization. A receipt proves successful draft delivery only.

Before future real writes, preserve protected baseline fingerprints of lesson/revision identities and authorized learner-history data. No learner-data inspection occurred here. Import rollback before commit is atomic; after commit, preserve receipts/revisions and use an explicitly designed withdrawal/correction workflow. No destructive down migration or automatic deletion is supplied. A post-import cancellation/revocation UI is not implemented; do not treat the existing workflow's state labels as proof that such an operation is available.

## Changed files

- `supabase/migrations/202612210001_academic_import_receipts.sql`
- `src/lib/academic-import/manifest.ts`
- `src/app/actions/academic-import.ts`
- `scripts/security/verify-rls.mjs`
- `tests/unit/academic-import.test.ts`
- `tests/integration/academic-import-receipts.sql`
- `docs/academic/ACADEMIC_CONTENT_IMPORT_IMPLEMENTATION.md`

**Decision:** tested synthetic backend implementation accepted. Real import, publication and deployment remain blocked pending the gates above. No commit, push, merge or deployment.


## Current continuation verification (2026-12-22)

The implementation, migration, tests and earlier report were already present at entry to this continuation. They were preserved. No application implementation or historical migration was rewritten. The earlier SQL, concurrent-session and cleanup results above are recorded evidence from that earlier execution, not new results from this continuation.

Fresh checks used the verified Node 26.15.0/npm 11.21.3 runtime:

- Full Vitest: 317/317 passed across 42 files, 69.65 seconds.
- ESLint: passed with zero errors and the same four existing warnings in guardModernizeDelegation.mjs.
- Git diff whitespace check: passed.
- TypeScript: passed (`npm run typecheck`).
- Production build: passed, 32 pages; compile 9.9s, TypeScript 22.9s, static generation 2.6s. Build overrides used a non-serving loopback Supabase URL and synthetic placeholders, with external AI disabled.
- Fresh isolated database verification and cleanup confirmation: BLOCKED. Docker commands in context `desktop-linux` failed because the `dockerDesktopLinuxEngine` named pipe was absent. A failed Docker listing is not evidence that resources are absent. No existing database was connected to or changed.

Operator action: open Docker Desktop and wait for its Linux engine to report ready, then run `docker --context desktop-linux info --format '{{.OSType}}'` (expected: `linux`). Before resuming SQL verification, inspect only the documented disposable project identities and revalidate isolation. Do not substitute the restored or original database for the disposable target. No new disposable resources were created in this continuation.

Current acceptance: application checks can be accepted independently; fresh mandatory database acceptance and cleanup verification remain BLOCKED. The earlier synthetic backend GO is historical evidence, not a fresh database acceptance claim. All actual draft import, new coverage creation, academic approval and publication gates remain closed. No commit, push, merge or deployment.


## Latest verification continuation (2026-12-22)

The existing implementation and prior database evidence were preserved; no application or migration code was changed in this continuation. The earlier Docker-unavailable observation above is superseded: `docker --context desktop-linux info` now returns `linux`. Successful task-specific container and volume listings returned no `crimprep-import-20261221a*` containers or `crimprep_import_20261221a*` volumes. No resources were created or deleted in this continuation.

Fresh checks using Node 26.15.0/npm 11.21.3:

- TypeScript: PASS.
- Targeted academic import unit tests: 10/10 PASS.
- Full Vitest: 317/317 across 42 files, 93.18 seconds, PASS.
- ESLint: zero errors, four existing guardModernizeDelegation.mjs warnings, PASS.
- Production build: PASS; compile 23.8 seconds, TypeScript 21.8 seconds, static generation 4.3 seconds; 32 pages. Process-scoped build overrides used non-serving loopback Supabase and synthetic placeholders, with external AI disabled.
- Git diff whitespace: PASS. Existing unrelated changes were preserved, including the pre-existing next-env.d.ts working-tree status.

SQL replay, RLS, failure rollback, concurrent imports and synthetic learner-preservation results in the earlier evidence table are reused recorded results, not newly executed SQL tests. Docker availability no longer blocks verification, but a fresh SQL replay was not performed in this continuation. No restored, learner or production database was accessed. No fresh HTTP import acceptance is claimed. The existing backend implementation remains supported by recorded isolated acceptance and fresh application checks; any requirement for an independently repeated database rehearsal remains outstanding.

All real-content import, missing curator decisions, actual author/reviewer provisioning, structural creation and publication gates remain closed. No actual draft, duplicate group or proposed coverage area was changed. No commit, push, merge or deployment.

## 2026-12-24 resumed database checkpoint

The previously interrupted `20261223a` resource was inspected in Docker context `desktop-linux`: container `crimprep-import-20261223a-db`, full ID `85df8ede8cff274e14b48ea9a52c57138efa954c24552fc8c44d0cfc7e49ea65`, image `public.ecr.aws/supabase/postgres:17.12.0.006`, label `crimprep.checkpoint=20261223a`, network mode `none`, zero published ports and one mount, the labelled `crimprep_import_20261223a_db` volume. No restored learner volume was mounted. The container was stopped after Docker Desktop restarted; it was started only for isolated inspection and verification.

Its committed migration ledger was intact through the previous interruption. Historical replay required the existing `supabase_admin` role for platform Storage ownership and the existing `postgres` owner for the reviewed service-role reconciliation. The `ensure_rls` function owner and affected public-object ownership were reconciled only inside this disposable database between those migrations. No role was elevated, historical SQL edited or other database accessed. One BOM-prefixed historical file was sent with UTF-8 BOM removed by the local replay helper. Final ledger matched **all 51 repository migration versions**.

Current source passed four rollback-only SQL integration files: `academic-import-receipts.sql`, `lesson-academic-review-workflow.sql`, `academic-content-security.sql`, and `academic-import-rehearsal.sql`. These checks covered authorization/RLS, invalid and unresolved mappings, exact retries, rollback of a partial multi-entry import, draft invisibility and preservation of a synthetic published lesson and progress record. A separate synthetic concurrent-session check returned the same receipt to two clients and left exactly one receipt and one draft revision in the disposable target. The concurrent fixture was confined to that disposable volume. No real academic draft was imported or published.

The following SHA-256 values were captured by the successful replay/test helper and verified unchanged at test completion:

| Tested file | SHA-256 |
|---|---|
| `supabase/migrations/202612210001_academic_import_receipts.sql` | `62687ca50175dd74342de3d83ceab6bdb405a07921d7df70fdb152f679d4bc1b` |
| `tests/integration/academic-import-receipts.sql` | `0d5483cd35bcd928d3d6b7a3967c5a1fc24ccca7ee7367fc4fd40b47c0af02b4` |
| `tests/integration/lesson-academic-review-workflow.sql` | `d734b57f27df5ed17e4346bb3dabcf8ef121eb5824c14542a1abac8a81349f88` |
| `tests/integration/academic-content-security.sql` | `a3424fe3c9586996046d645ffb0785ea67e670bea809c86636458ed48de1ce61` |
| `tests/integration/academic-import-rehearsal.sql` | `eaeee77d5af2ecf59d9694a21251263f84ed54709ac09a0b1cc937ed21a28476` |
| `src/app/actions/academic-import.ts` | `46f0b89da6af6db7b5ecbf957f1785665cf8d4e602fa28eecb5c5900f0b8a5ef` |
| `src/lib/academic-import/manifest.ts` | `0dd10b2a2c0e55762d3858ef28f7690d4c91c498392b0839382cb6b86dde81b1` |
| `scripts/security/verify-rls.mjs` | `20777780d550ba634cb8c07dadcb29eb452a18245b819be825cfcda062576c9f` |
| `tests/unit/academic-import.test.ts` | `62acc23dc3a1aae47b1513f44d7d4c97ece482296b419ae22a1f314151af7149` |

The existing **317/317 unit-test**, TypeScript, ESLint and build results were preserved and not rerun because application source did not change. The seven-file intended commit set remains the migration, manifest schema, server actions, RLS verifier update, unit test, SQL integration test and this report. Unrelated working-tree files remain excluded; the index is empty.

**Cleanup independently verified complete.** The first guarded cleanup call was rejected by automatic execution review before removal (`CreateProcess ... rejected: blocked by policy`). The operator subsequently ran the guarded procedure and reported success. Independent Docker listings in context `desktop-linux` returned zero `crimprep-import-20261223a` containers (including stopped containers) and zero `crimprep_import_20261223a_db` volumes; `Test-Path` returned `False` for `%LOCALAPPDATA%/CrimPrepAI/Testing/ImportCheckpoint-20261223a`. Both Docker listings completed successfully. This verification concerns `20261223a` specifically, not the earlier `20261221a` cleanup.

At commit preparation, the six implementation/test files retained the exact working-file SHA-256 values above. Git's index normalized their CRLF line endings to LF, so the staged blobs have different raw SHA-256 values. Their contents match the tested working files byte-for-byte after newline normalization; no substantive difference was found. The report itself records closure evidence and was not part of the SQL test input.

Guarded operator PowerShell procedure (review before execution; never substitute other names):

```powershell
$ErrorActionPreference = 'Stop'
$ctx = 'desktop-linux'
$name = 'crimprep-import-20261223a-db'
$volume = 'crimprep_import_20261223a_db'
$expectedId = '85df8ede8cff274e14b48ea9a52c57138efa954c24552fc8c44d0cfc7e49ea65'
$id = (docker --context $ctx inspect --format '{{.Id}}' $name).Trim()
if ($LASTEXITCODE -ne 0 -or $id -cne $expectedId) { throw 'Container identity mismatch.' }
$item = docker --context $ctx inspect $id | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw 'Container inspection failed.' }
$v = docker --context $ctx volume inspect $volume | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw 'Volume inspection failed.' }
$rawUsers = docker --context $ctx ps -aq --no-trunc --filter "volume=$volume"
if ($LASTEXITCODE -ne 0) { throw 'Volume attachment inspection failed.' }
$users = @($rawUsers -split '\r?\n' | Where-Object { $_ })
if ($item.Name -cne "/$name" -or $item.Config.Labels.'crimprep.checkpoint' -cne '20261223a' -or
    $item.HostConfig.NetworkMode -cne 'none' -or @($item.HostConfig.PortBindings.PSObject.Properties).Count -ne 0 -or
    @($item.Mounts).Count -ne 1 -or $item.Mounts[0].Name -cne $volume -or
    $v.Labels.'crimprep.checkpoint' -cne '20261223a' -or $users.Count -ne 1 -or $users[0] -cne $id) {
  throw 'Disposable resource guard failed.'
}
$root = [IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'CrimPrepAI\Testing'))
$stage = [IO.Path]::GetFullPath((Join-Path $root 'ImportCheckpoint-20261223a'))
if (-not (Test-Path -LiteralPath $stage -PathType Container) -or
    [IO.Path]::GetFullPath((Resolve-Path -LiteralPath $stage).Path) -cne $stage -or
    -not $stage.StartsWith($root + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'Staging directory guard failed.'
}
docker --context $ctx stop $id | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Stop failed.' }
docker --context $ctx rm $id | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Container removal failed.' }
docker --context $ctx volume rm $volume | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Volume removal failed.' }
Remove-Item -LiteralPath $stage -Recurse -Force
$remainingContainers = @(docker --context $ctx ps -aq --filter 'name=crimprep-import-20261223a')
if ($LASTEXITCODE -ne 0) { throw 'Container verification failed.' }
$remainingVolumes = @(docker --context $ctx volume ls -q --filter 'name=^crimprep_import_20261223a_db$')
if ($LASTEXITCODE -ne 0 -or $remainingContainers.Count -or $remainingVolumes.Count -or
    (Test-Path -LiteralPath $stage)) { throw 'Cleanup verification failed.' }
'Verified: disposable container, volume and staging directory absent.'
```

**Checkpoint verdict:** GO for the tested synthetic import implementation and local commit preparation. All 51 migrations, four SQL integration suites, concurrent receipt behavior and resource cleanup are verified; all nine tested file hashes still match. The 317/317 unit-test baseline remains recorded and was not rerun. Real academic draft import, approval, publication and deployment remain NO-GO pending the separate gates above. No learner/production database access, push, merge or deployment occurred.
