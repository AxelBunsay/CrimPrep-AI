param(
  [ValidateSet('all', 'success', 'failure', 'timeout')]
  [string]$RunOnly = 'all'
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$containerName = 'supabase_db_crimprep-p11-20880fed9979'
$localApiUrl = 'http://127.0.0.1:56001'
$database = 'postgres'
$supabaseCli = Join-Path $env:LOCALAPPDATA 'npm-cache\_npx\b96a6bd565c470ce\node_modules\@supabase\cli-windows-x64\bin\supabase.exe'
$migrationPath = Join-Path $repositoryRoot 'supabase\migrations\20261204065449_phase11_service_role_least_privilege_reconciliation.sql'
$environmentNames = @(
  'AI_ENABLED',
  'PHASE11_LOCAL_E2E_ENABLED',
  'PHASE11_LOCAL_SUPABASE_URL',
  'PHASE11_LOCAL_PUBLISHABLE_KEY',
  'PHASE11_LOCAL_SERVICE_ROLE_KEY',
  'PHASE7_E2E_ENABLED',
  'PHASE8_E2E_ENABLED',
  'PHASE7_TEST_MOCK_SCENARIO',
  'PHASE7_TEST_TIMEOUT_MS',
  'PHASE7_OWNER_A_EMAIL',
  'PHASE7_OWNER_A_PASSWORD',
  'PHASE7_OWNER_B_EMAIL',
  'PHASE7_OWNER_B_PASSWORD'
)
$originalEnvironment = @{}
foreach ($name in $environmentNames) {
  $originalEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
$configHashes = @{}
foreach ($fileName in @('.env', '.env.local')) {
  $configPath = Join-Path $repositoryRoot $fileName
  if (Test-Path -LiteralPath $configPath -PathType Leaf) {
    $configHashes[$fileName] = (Get-FileHash -LiteralPath $configPath -Algorithm SHA256).Hash
  }
}

function Invoke-LocalSql {
  param([Parameter(Mandatory = $true)][string]$Sql)

  $output = @($Sql | & $script:docker.Source exec -i $script:containerName psql -X -U postgres -d $script:database -v ON_ERROR_STOP=1 -At 2>&1)
  $exitCode = $LASTEXITCODE
  if ($exitCode -ne 0) {
    throw "Disposable local PostgreSQL command failed with exit code ${exitCode}: $($output -join "`n")"
  }
  return ($output -join "`n").Trim()
}

function Get-LocalEnvironment {
  param([Parameter(Mandatory = $true)][string]$StatusOutput)

  $values = @{}
  foreach ($line in ($StatusOutput -split "\r?\n")) {
    if ($line.Trim() -match '^(API_URL|PUBLISHABLE_KEY|ANON_KEY|SERVICE_ROLE_KEY|JWT_SECRET)=(.*)$') {
      $name = $Matches[1]
      $value = $Matches[2].Trim()
      if ($value.Length -ge 2 -and $value.StartsWith('"') -and $value.EndsWith('"')) {
        $value = $value.Substring(1, $value.Length - 2)
      } elseif ($value.Length -ge 2 -and $value.StartsWith("'") -and $value.EndsWith("'")) {
        $value = $value.Substring(1, $value.Length - 2)
      }
      $values[$name] = $value
    }
  }
  return $values
}

function Invoke-CapturedNative {
  param(
    [Parameter(Mandatory = $true)][string]$Executable,
    [Parameter(Mandatory = $true)][string[]]$Arguments
  )

  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $output = @(& $Executable @Arguments 2>&1 | ForEach-Object { [string]$_ })
    $exitCode = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previousPreference
  }
  return [pscustomobject]@{ Output = $output; ExitCode = $exitCode }
}

function Assert-LocalBaseline {
  $result = Invoke-LocalSql @'
do $phase11_application_preflight$
begin
  if (select count(*) from supabase_migrations.schema_migrations) <> 14 then
    raise exception 'Expected the validated 14-migration disposable database';
  end if;
  if (
    select count(*)
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
  ) <> 42 then
    raise exception 'Expected all 42 application tables to have RLS enabled';
  end if;
  if not (select app_limit = 20 and user_limit = 5 from public.ai_quota_config where id = true) then
    raise exception 'The disposable AI quota baseline is not 20/5';
  end if;
  if exists (select 1 from auth.users where email like 'phase11-%@example.test') then
    raise exception 'Synthetic Phase 11 users already exist; refusing to reuse or remove them';
  end if;
end;
$phase11_application_preflight$;
'@
  if ($result -ne 'DO') { throw 'The local application baseline assertion did not complete as expected.' }
}

try {
  $branch = (& git -C $repositoryRoot branch --show-current).Trim()
  if ($LASTEXITCODE -ne 0 -or $branch -ne 'development') {
    throw 'This local application test runner is restricted to the development branch.'
  }

  $aiSettings = New-Object System.Collections.Generic.List[string]
  foreach ($envFile in @('.env.local', '.env')) {
    $path = Join-Path $repositoryRoot $envFile
    if (Test-Path -LiteralPath $path -PathType Leaf) {
      foreach ($line in [System.IO.File]::ReadAllLines($path)) {
        if ($line -match '^\s*AI_ENABLED\s*=\s*(.*?)\s*$') {
          $aiSettings.Add($Matches[1].Trim([char]34, [char]39))
        }
      }
    }
  }
  if ($env:AI_ENABLED) { $aiSettings.Add($env:AI_ENABLED.Trim([char]34, [char]39)) }
  if ($aiSettings.Count -eq 0 -or @($aiSettings | Where-Object { $_ -ne 'false' }).Count -gt 0) {
    throw 'AI_ENABLED must be explicitly false in the local environment and process.'
  }
  if (-not [string]::IsNullOrWhiteSpace($env:SUPABASE_PROJECT_REF)) {
    throw 'A cloud project reference is set in the process; refusing database access.'
  }

  if (-not (Test-Path -LiteralPath $supabaseCli -PathType Leaf)) {
    throw 'The previously verified Supabase CLI executable is missing; this runner will not install it.'
  }
  $versionResult = Invoke-CapturedNative -Executable $supabaseCli -Arguments @('--version')
  if ($versionResult.ExitCode -ne 0 -or ($versionResult.Output -join ' ').Trim() -notmatch '^3\.5\.0\b') {
    throw 'The previously verified Supabase CLI version 3.5.0 is required.'
  }
  if (-not (Test-Path -LiteralPath $migrationPath -PathType Leaf)) {
    throw 'The official local service-role reconciliation migration is missing.'
  }

  $script:docker = Get-Command docker -ErrorAction SilentlyContinue
  if (-not $script:docker) { throw 'Docker CLI is required; this runner does not install software.' }
  $contextName = (& $script:docker.Source context show 2>$null).Trim()
  if ($LASTEXITCODE -ne 0 -or $contextName -ne 'desktop-linux') {
    throw 'The active Docker context is not the local Docker Desktop Linux engine.'
  }
  $contextEndpoint = (& $script:docker.Source context inspect $contextName --format '{{.Endpoints.docker.Host}}' 2>$null).Trim()
  if ($LASTEXITCODE -ne 0 -or $contextEndpoint -notmatch '^npipe:////\./pipe/dockerDesktopLinuxEngine$') {
    throw 'The active Docker context does not target the local Desktop engine.'
  }
  $engine = (& $script:docker.Source info --format '{{.OperatingSystem}}|{{.Name}}|{{.OSType}}' 2>$null).Trim()
  if ($LASTEXITCODE -ne 0 -or $engine -ne 'Docker Desktop|docker-desktop|linux') {
    throw 'Docker engine verification did not identify local Docker Desktop.'
  }
  $script:containerName = $containerName
  $script:database = $database
  $containerOutput = & $script:docker.Source inspect $containerName 2>$null
  $containerInspectExitCode = $LASTEXITCODE
  if ($containerInspectExitCode -ne 0) {
    throw 'The exact disposable Phase 11 PostgreSQL container could not be inspected.'
  }
  $containerInfo = @($containerOutput | ConvertFrom-Json)[0]
  $containerHealth = $containerInfo.State.Health.Status
  $containerProject = $containerInfo.Config.Labels.'com.supabase.cli.project'
  $workdir = $containerInfo.Config.Labels.'com.supabase.cli.workdir'
  if ($containerInfo.Name -ne "/$containerName" -or $containerHealth -ne 'healthy' -or $containerProject -ne 'crimprep-p11-20880fed9979' -or [string]::IsNullOrWhiteSpace($workdir)) {
    throw 'The exact disposable Phase 11 PostgreSQL container is not healthy or its project label is unexpected.'
  }
  $linkedRef = Join-Path $workdir 'supabase\.temp\project-ref'
  if (Test-Path -LiteralPath $linkedRef) {
    throw 'The disposable Supabase workspace contains a linked project reference; refusing database access.'
  }

  $statusResult = Invoke-CapturedNative -Executable $supabaseCli -Arguments @('status', '--workdir', $workdir, '-o', 'env')
  if ($statusResult.ExitCode -ne 0) {
    throw 'Supabase local status failed for the verified disposable workspace.'
  }
  $localEnvironment = Get-LocalEnvironment ($statusResult.Output -join "`n")
  if ($localEnvironment.API_URL -ne $localApiUrl -or [string]::IsNullOrWhiteSpace($localEnvironment.PUBLISHABLE_KEY) -or [string]::IsNullOrWhiteSpace($localEnvironment.SERVICE_ROLE_KEY)) {
    throw 'Supabase local status did not provide the expected loopback endpoint and required local credentials.'
  }
  $env:AI_ENABLED = 'false'

  Assert-LocalBaseline
  $permissionState = Invoke-LocalSql @'
select
  pg_catalog.has_table_privilege('service_role', 'public.materials', 'SELECT') || ':' ||
  pg_catalog.has_table_privilege('service_role', 'public.ai_quota_config', 'UPDATE') || ':' ||
  pg_catalog.has_function_privilege('service_role', 'public.reserve_ai_quota(uuid,uuid)', 'EXECUTE');
'@
  $globalDefaultsBefore = Invoke-LocalSql @'
select coalesce(string_agg(
  concat_ws(':', d.defaclrole::regrole::text, d.defaclobjtype::text, d.defaclacl::text),
  ';' order by d.defaclrole, d.defaclobjtype
), '')
from pg_catalog.pg_default_acl d
where d.defaclnamespace = 0;
'@

  if ($permissionState -ne 'false:false:true') {
    throw 'The official 14-migration local baseline does not have the expected restricted service-role permissions.'
  }
  $masteryIdSelect = Invoke-LocalSql "select pg_catalog.has_column_privilege('service_role', 'public.mastery_snapshots', 'id', 'SELECT')::text;"
  if ($masteryIdSelect -ne 'true') {
    throw 'The official local migration did not preserve the mastery snapshot id-only SELECT permission.'
  }
  Write-Host 'Verified persisted service-role permissions from the official local migration.'

  $contractPath = Join-Path $repositoryRoot 'tests\integration\phase11-service-role-least-privilege-postgres.sql'
  $contractSql = [System.IO.File]::ReadAllText($contractPath)
  $migrationInclude = '\ir ../../supabase/migrations/20261204065449_phase11_service_role_least_privilege_reconciliation.sql'
  if (-not $contractSql.Contains($migrationInclude)) {
    throw 'The runtime permission contract no longer references the official migration in the expected way.'
  }
  $contractSql = $contractSql.Replace($migrationInclude, '-- Official migration already applied; assert persisted state.')
  Invoke-LocalSql $contractSql | Out-Null

  $servicePermissions = Invoke-LocalSql @'
select
  pg_catalog.has_table_privilege('service_role', 'public.materials', 'SELECT') || ':' ||
  pg_catalog.has_table_privilege('service_role', 'public.ai_quota_config', 'UPDATE') || ':' ||
  pg_catalog.has_function_privilege('service_role', 'public.reserve_ai_quota(uuid,uuid)', 'EXECUTE');
'@
  if ($servicePermissions -ne 'false:false:true') {
    throw 'Independent application connections do not observe the reviewed service-role permission set.'
  }

  $portListener = Get-NetTCPConnection -LocalPort 3102 -State Listen -ErrorAction SilentlyContinue
  if ($portListener) { throw 'Local Playwright port 3102 is already in use; refusing to reuse another application server.' }
  if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'npm is unavailable; this runner does not install software.' }

  $results = New-Object System.Collections.Generic.List[object]
  $failedScenarios = New-Object System.Collections.Generic.List[string]
  $scenarios = @(
    @{ Name = 'success'; TestArgs = @() },
    @{ Name = 'failure'; TestArgs = @('tests/integration/e2e/review-studio.spec.ts', '--grep', 'persists a failed job') },
    @{ Name = 'timeout'; TestArgs = @('tests/integration/e2e/review-studio.spec.ts', '--grep', 'times out and cancels the mock request') }
  )
  if ($RunOnly -ne 'all') {
    $scenarios = @($scenarios | Where-Object { $_.Name -eq $RunOnly })
  }
  foreach ($scenario in $scenarios) {
    $runId = [guid]::NewGuid().ToString('N')
    $env:PHASE11_LOCAL_E2E_ENABLED = 'true'
    $env:PHASE11_LOCAL_SUPABASE_URL = $localEnvironment.API_URL.TrimEnd('/')
    $env:PHASE11_LOCAL_PUBLISHABLE_KEY = $localEnvironment.PUBLISHABLE_KEY
    $env:PHASE11_LOCAL_SERVICE_ROLE_KEY = $localEnvironment.SERVICE_ROLE_KEY
    $env:PHASE7_E2E_ENABLED = 'true'
    $env:PHASE8_E2E_ENABLED = 'true'
    $env:PHASE7_TEST_MOCK_SCENARIO = $scenario.Name
    $env:PHASE7_TEST_TIMEOUT_MS = '30000'
    $env:PHASE7_OWNER_A_EMAIL = "phase11-$runId-owner-a@example.test"
    $env:PHASE7_OWNER_A_PASSWORD = "LocalOnly-$runId-A!"
    $env:PHASE7_OWNER_B_EMAIL = "phase11-$runId-owner-b@example.test"
    $env:PHASE7_OWNER_B_PASSWORD = "LocalOnly-$runId-B!"

    Write-Host "Running Phase 11 local browser scenario: $($scenario.Name)"
    $testArgs = @($scenario.TestArgs)
    $testResult = Invoke-CapturedNative -Executable 'npm' -Arguments (@('run', 'test:e2e:phase11-local', '--') + $testArgs)
    $exitCode = $testResult.ExitCode
    foreach ($line in $testResult.Output) { Write-Output $line }
    $text = $testResult.Output -join "`n"
    $passed = 0
    $failed = 0
    $skipped = 0
    if ($text -match '(\d+)\s+passed') { $passed = [int]$Matches[1] }
    if ($text -match '(\d+)\s+failed') { $failed = [int]$Matches[1] }
    if ($text -match '(\d+)\s+skipped') { $skipped = [int]$Matches[1] }
    if ($text -match '(\d+)\s+did not run') { $skipped = [int]$Matches[1] }
    $results.Add([pscustomobject]@{
      Scenario = $scenario.Name
      ExitCode = $exitCode
      Passed = $passed
      Failed = $failed
      Skipped = $skipped
    })
    if ($exitCode -ne 0) {
      $failedScenarios.Add($scenario.Name)
      Write-Warning "Playwright scenario '$($scenario.Name)' failed with exit code $exitCode; continuing with the independent local mock scenario."
    }
  }

  $finalState = Invoke-LocalSql @'
do $phase11_application_postflight$
begin
  if (select count(*) from supabase_migrations.schema_migrations) <> 14 then
    raise exception 'The disposable migration ledger changed from 14 entries';
  end if;
  if (
    select count(*) from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity
  ) <> 42 then
    raise exception 'The application RLS baseline changed';
  end if;
  if not (select app_limit = 20 and user_limit = 5 from public.ai_quota_config where id = true) then
    raise exception 'The original AI quota limits were not restored';
  end if;
  if exists (select 1 from auth.users where email like 'phase11-%@example.test')
    or exists (select 1 from public.review_sessions where title like 'Phase 11%')
    or exists (select 1 from public.ai_generation_jobs where source_fingerprint like 'phase11-%') then
    raise exception 'Synthetic Phase 11 records remain after browser cleanup';
  end if;
end;
$phase11_application_postflight$;
'@
  if ($finalState -ne 'DO') { throw 'The final local application baseline assertion did not complete as expected.' }
  $globalDefaultsAfter = Invoke-LocalSql @'
select coalesce(string_agg(
  concat_ws(':', d.defaclrole::regrole::text, d.defaclobjtype::text, d.defaclacl::text),
  ';' order by d.defaclrole, d.defaclobjtype
), '')
from pg_catalog.pg_default_acl d
where d.defaclnamespace = 0;
'@
  if ($globalDefaultsBefore -ne $globalDefaultsAfter) {
    throw 'Global default privileges changed during local application testing.'
  }

  foreach ($fileName in $configHashes.Keys) {
    $configPath = Join-Path $repositoryRoot $fileName
    if (-not (Test-Path -LiteralPath $configPath -PathType Leaf) -or (Get-FileHash -LiteralPath $configPath -Algorithm SHA256).Hash -ne $configHashes[$fileName]) {
      throw "The local application configuration file changed during testing: $fileName"
    }
  }

  Write-Host 'Phase 11 local application-level results:'
  foreach ($result in $results) {
    Write-Host ("{0}: exit={1}, passed={2}, failed={3}, skipped={4}" -f $result.Scenario, $result.ExitCode, $result.Passed, $result.Failed, $result.Skipped)
  }
  Write-Host 'Disposable database cleanup, quota restoration, global defaults, and local configuration checks passed.'
  if ($failedScenarios.Count -gt 0) {
    throw "Playwright scenarios failed: $($failedScenarios -join ', ')."
  }
} finally {
  foreach ($name in $environmentNames) {
    [Environment]::SetEnvironmentVariable($name, $originalEnvironment[$name], 'Process')
  }
}
