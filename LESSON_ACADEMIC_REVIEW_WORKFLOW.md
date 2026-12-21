# Lesson Academic Review Workflow

**Status:** Implemented and technically verified with synthetic data in an isolated local Supabase stack. No real academic draft was approved or published. The workflow is not a substitute for qualified academic review.

## Implementation

Migration `202612200001_lesson_academic_review_workflow.sql` adds three RLS-protected tables:

- `learning_content_reviewers` records administrator-provisioned author, academic reviewer, and publisher scopes. Authenticated users can read only their own role; role writes are service-role-only.
- `learning_content_reviews` binds each decision to one lesson revision, its author, SHA-256 content snapshot, workflow state/version, assignee, decision timestamps, and publication timestamp.
- `learning_content_review_events` stores an append-only decision and assignment history, including actor, exact revision/hash, state version, comment, and time.

Trusted server-only RPCs create immutable draft revisions and transition submissions. Database guards reject identity/hash changes, direct state/assignee changes, fabricated event inserts, stale state versions, self-review, unassigned review decisions, unverified source provenance, and publication of anything other than the latest independently approved revision. Reviewer and publisher roles must be independent of the author and of each other. Role assignment remains an administrator provisioning operation; there is no public role-assignment UI.

Revision creation is additive. A new draft does not replace the current learner-visible revision. Publication atomically updates the lesson snapshot and current revision pointer while retaining earlier revisions and existing assessment records. The learner revision policy exposes only the current revision of a published, verified lesson in a published module. Existing revisions were not assigned fabricated approval records.

Review Studio now links authorized workflow users to `/lesson-review`. The queue shows revision number, content hash, state version, snapshot, history, feedback, and role-appropriate submit, assign, approve, reject, revision-request, and publish controls. Server actions use the authenticated identity, validate role and assignment, call trusted RPCs, and return generic errors rather than raw database diagnostics.

## Verification evidence

All database operations below targeted the disposable local test stack, not the restored learner database, Instance A, Instance B, or production.

- The 49-migration baseline plus the new additive migration was present as 50 ledger versions. The final migration SQL was reapplied in the isolated database after the targeted fixes; it completed successfully. The database reported 103 current RLS policies: the previous 100 plus three workflow-table policies.
- The new rollback-only SQL integration test passed through draft creation/submission, unassigned publisher queue access, assignment isolation, self-approval and publisher-as-reviewer denial, rejection, revision request, new-revision resubmission, approval attribution/comments/timestamp, rejection of stale state and stale content-version publication, successful independent publication, immutable published content, learner invisibility before publication, current-revision practice provenance, flashcard provenance, and adaptive-source eligibility. It also verifies that authenticated users cannot execute the privileged RPCs or write review states/events directly.
- Existing `academic-content-security.sql` and `academic-import-rehearsal.sql` integration tests passed against the isolated stack. The academic-security policy-count assertion was updated from 100 to 103 for the additive workflow policies.
- A temporary synthetic Auth/PostgREST/Kong stack was bound only to loopback. An authenticated Chromium test completed author submission, publisher assignment, independent reviewer approval, and publisher publication through the application. Seven public/authentication browser smoke tests also passed. The browser fixture published only synthetic test content inside the disposable database.
- Vitest: **307 passed**, 41 files. This exceeds the 303-test baseline by four workflow tests.
- TypeScript: passed.
- ESLint: passed with 0 errors and four existing warnings in `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`.
- Production build: passed; `/lesson-review` renders behind a Suspense boundary for request-time authentication data.
- External AI remained disabled.

The read-only Phase 12.9 inventory assertion was also invoked after the browser fixture had intentionally added a synthetic lesson/account set to this disposable database. It stopped at its exact `126 lessons / 608 mappings / 620 candidates` inventory assertion; its transaction rolled back. This is an expected fixture mismatch, not evidence of learner-database drift. The isolated workflow-specific authorization checks and the academic hardening/import integration suites passed.

## Disposable fixture and cleanup

Synthetic browser testing created four `.invalid` Auth users, three synthetic workflow roles, one lesson/module, and its review revisions in the disposable database. SQL-only tests rolled back their fixtures. No learner or production records were used. The exact disposable resources used for this task were:

- Containers: `crimprep-lesson-review-20261220a-db`, `crimprep-lesson-review-20261220a-auth`, `crimprep-lesson-review-20261220a-rest`, `crimprep-lesson-review-20261220a-kong`.
- Database volume: `crimprep_lesson_review_20261220a_db`.
- Docker network: `crimprep_lesson_review_20261220a_net`.
- Protected local staging directory: `%LOCALAPPDATA%\CrimPrepAI\Testing\LessonReview-20261220a`.

**Cleanup verified complete (2026-12-21).** After the operator performed guarded cleanup, independent read-only listings in Docker context `desktop-linux` returned zero matching containers (including stopped containers), zero matching database volumes, and zero matching networks. `Test-Path` returned `False` for the exact staging directory above. Each Docker listing completed successfully; absence was not inferred from a failed connection. No learner database was queried or changed during closure.

The prior agent cleanup attempt was rejected by the execution approval layer before it ran. The corrected operator procedure below is retained as historical evidence; do not rerun it now that these resources are absent. It uses full container IDs for volume attachment comparisons, checks stopped containers' configured networks separately from live endpoints, and removes containers without force. It refuses cleanup if identities, state, network configuration, live network endpoints, volume attachment, port binding, or staging path differ.

```powershell
$ErrorActionPreference = 'Stop'
$context = 'desktop-linux'
$expectedContainers = @(
  'crimprep-lesson-review-20261220a-db',
  'crimprep-lesson-review-20261220a-auth',
  'crimprep-lesson-review-20261220a-rest',
  'crimprep-lesson-review-20261220a-kong'
)
$dbContainer = 'crimprep-lesson-review-20261220a-db'
$volume = 'crimprep_lesson_review_20261220a_db'
$network = 'crimprep_lesson_review_20261220a_net'
$staging = [IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'CrimPrepAI\Testing\LessonReview-20261220a'))

function Invoke-DockerRead {
  param([Parameter(Mandatory)][string[]]$Arguments)
  $result = & docker --context $context @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Docker read-only verification failed: docker $($Arguments[0])" }
  return $result
}

if (-not (Test-Path -LiteralPath $staging -PathType Container)) { throw 'Expected staging directory is missing; stop and inspect manually.' }
if ([IO.Path]::GetFullPath((Resolve-Path -LiteralPath $staging).Path) -ne $staging) { throw 'Staging path mismatch.' }

$actualContainers = @()
$containerIds = @{}
foreach ($name in $expectedContainers) {
  $id = (Invoke-DockerRead @('inspect', '--format', '{{.Id}}', $name)).Trim()
  if (-not $id) { throw "Expected container missing: $name" }
  if ($id -notmatch '^[0-9a-fA-F]{64}$') { throw "Container ID is not a full Docker ID: $name" }
  $actualName = (Invoke-DockerRead @('inspect', '--format', '{{.Name}}', $id)).TrimStart('/')
  if ($actualName -ne $name) { throw "Container identity mismatch: $name" }
  $state = (Invoke-DockerRead @('inspect', '--format', '{{.State.Status}}', $id)).Trim()
  if ($state -ne 'exited') { throw "Container is not stopped: $name ($state)" }
  $containerNetworks = ConvertFrom-Json -InputObject (Invoke-DockerRead @('inspect', '--format', '{{json .NetworkSettings.Networks}}', $id))
  if (@($containerNetworks.PSObject.Properties.Name) -notcontains $network) { throw "Container network configuration mismatch: $name" }
  $actualContainers += $actualName
  $containerIds[$name] = $id
}
if (@(Compare-Object ($expectedContainers | Sort-Object) ($actualContainers | Sort-Object)).Count -ne 0) { throw 'Container inventory mismatch.' }

$networkName = (Invoke-DockerRead @('network', 'inspect', '--format', '{{.Name}}', $network)).Trim()
if ($networkName -ne $network) { throw 'Network identity mismatch.' }
$liveNetworkEndpoints = ConvertFrom-Json -InputObject (Invoke-DockerRead @('network', 'inspect', '--format', '{{json .Containers}}', $network))
$liveEndpointNames = @($liveNetworkEndpoints.PSObject.Properties | ForEach-Object { $_.Name } | Where-Object { $_ })
if ($liveEndpointNames.Count -gt 0) { throw 'Unexpected live network endpoint; stop and inspect manually.' }
$volumeUsersRaw = Invoke-DockerRead @('ps', '-aq', '--no-trunc', '--filter', "volume=$volume")
$volumeUsers = @($volumeUsersRaw -split '\r?\n' | Where-Object { $_ })
if ($volumeUsers.Count -ne 1 -or $volumeUsers[0] -ne $containerIds[$dbContainer]) { throw 'Database volume attachment mismatch.' }
$databaseMounts = ConvertFrom-Json -InputObject (Invoke-DockerRead @('inspect', '--format', '{{json .Mounts}}', $dbContainer))
if (@($databaseMounts | Where-Object { $_.Type -eq 'volume' -and $_.Name -eq $volume }).Count -ne 1) { throw 'Database named-volume mount mismatch.' }
$portBinding = ConvertFrom-Json -InputObject (Invoke-DockerRead @('inspect', '--format', '{{json .HostConfig.PortBindings}}', $dbContainer))
if ($portBinding.'5432/tcp'[0].HostIp -ne '127.0.0.1' -or $portBinding.'5432/tcp'[0].HostPort -ne '58520') { throw 'Database port binding mismatch.' }

docker --context $context rm $expectedContainers
if ($LASTEXITCODE -ne 0) { throw 'Container cleanup failed.' }
docker --context $context volume rm $volume
if ($LASTEXITCODE -ne 0) { throw 'Volume cleanup failed.' }
docker --context $context network rm $network
if ($LASTEXITCODE -ne 0) { throw 'Network cleanup failed.' }
Remove-Item -LiteralPath $staging -Recurse -Force
if (Test-Path -LiteralPath $staging) { throw 'Staging directory remains.' }

$remainingContainers = @(docker --context $context ps -aq --filter 'name=crimprep-lesson-review-20261220a-') | Where-Object { $_ }
$remainingVolumes = @(docker --context $context volume ls -q --filter "name=^$volume$")
$remainingNetworks = @(docker --context $context network ls -q --filter "name=^$network$")
if ($remainingContainers.Count -or $remainingVolumes.Count -or $remainingNetworks.Count -or (Test-Path -LiteralPath $staging)) { throw 'Cleanup verification failed.' }
'Verified: zero task containers, zero task volumes, zero task networks, and staging path absent.'
```

## Limitations and readiness

The workflow's structural, authorization, versioning, and learner-eligibility behavior is technically accepted. Real author/reviewer/publisher identities remain unassigned. Academic accuracy, source-to-claim quality, and decisions on the 37 draft topics require qualified human review. No draft imported from `docs/academic/` was approved or published. Production adoption requires an authorized administrator to provision least-privilege roles, plus a qualified independent reviewer and a separate publisher for each real submission.

**Technical workflow verdict: GO for the verified implementation checkpoint; disposable-resource cleanup is independently verified complete.**

**Academic publication verdict: NO-GO until qualified independent review and authorized publication occur.**

## Repository disposition

The closure commit is limited to the ten previously staged implementation/report files plus `docs/academic/ACADEMIC_CONTENT_SECURITY_HARDENING.md`, on `development` from baseline `007d57567d09b5a2f6933abf81ebe10c29f907b2`. The unrelated `AGENTS.md` modification, `.vscode/`, and existing academic draft/integration-design files remain excluded. The recorded 307/307 unit-test results and SQL/browser/typecheck/lint/build evidence above are reused: closure changes only documentation, and application tests were not rerun. Cleanup verification satisfies the remaining local checkpoint gate. Push, merge, academic publication, and deployment are not authorized by this closure request.
