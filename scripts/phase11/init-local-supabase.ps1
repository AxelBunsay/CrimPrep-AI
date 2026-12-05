[CmdletBinding()]
param(
  [Parameter(Mandatory = $false)]
  [string]$SupabaseExe,

  [switch]$ApproveBootstrap,

  [switch]$TestConfigTransformations
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$bootstrapPath = Join-Path $repositoryRoot 'docs\phase11\rls-auto-enable-bootstrap.proposed.sql'
$privilegeTestPath = Join-Path $repositoryRoot 'tests\integration\phase11-privilege-hardening-postgres.sql'
$snapshotPath = Join-Path $repositoryRoot 'docs\phase11\schema-snapshot.sql'
$manifestPath = Join-Path $repositoryRoot 'docs\phase11\local-migrations.sha256'
$configSource = Join-Path $repositoryRoot 'supabase\config.jsonc'
$migrationsSource = Join-Path $repositoryRoot 'supabase\migrations'
$privilegeMigrationPath = Join-Path $migrationsSource '20261204032015_phase11_authenticated_privilege_hardening.sql'
$serviceRoleMigrationPath = Join-Path $migrationsSource '20261204065449_phase11_service_role_least_privilege_reconciliation.sql'
$serviceRoleContractPath = Join-Path $repositoryRoot 'tests\integration\phase11-service-role-least-privilege-postgres.sql'
$serviceRoleRuntimePath = Join-Path $repositoryRoot 'tests\integration\phase11-service-role-runtime-local.sql'
$serviceRoleUpsertPath = Join-Path $repositoryRoot 'tests\integration\phase11-service-role-reconciliation-local.sql'

if (-not $ApproveBootstrap -and -not $TestConfigTransformations) {
  throw 'Review the bootstrap proposal first. Rerun with -ApproveBootstrap only after explicit approval.'
}
if ($ApproveBootstrap -and -not (Test-Path -LiteralPath $SupabaseExe -PathType Leaf)) {
  throw 'Supabase CLI executable was not found.'
}
if (-not (Test-Path -LiteralPath $bootstrapPath -PathType Leaf) -or
    -not (Test-Path -LiteralPath $privilegeMigrationPath -PathType Leaf) -or
    -not (Test-Path -LiteralPath $serviceRoleMigrationPath -PathType Leaf) -or
    -not (Test-Path -LiteralPath $privilegeTestPath -PathType Leaf) -or
    -not (Test-Path -LiteralPath $serviceRoleContractPath -PathType Leaf) -or
    -not (Test-Path -LiteralPath $serviceRoleRuntimePath -PathType Leaf) -or
    -not (Test-Path -LiteralPath $serviceRoleUpsertPath -PathType Leaf) -or
    -not (Test-Path -LiteralPath $snapshotPath -PathType Leaf) -or
    -not (Test-Path -LiteralPath $configSource -PathType Leaf) -or
    -not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) {
  throw 'A required Phase 11 bootstrap, snapshot, manifest, or local Supabase config file is missing.'
}

$branch = (& git -C $repositoryRoot branch --show-current).Trim()
if ($LASTEXITCODE -ne 0 -or $branch -ne 'development') {
  throw 'This procedure is restricted to the development branch.'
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
if ($env:AI_ENABLED) {
  $aiSettings.Add($env:AI_ENABLED.Trim([char]34, [char]39))
}
if ($aiSettings.Count -eq 0 -or @($aiSettings | Where-Object { $_ -ne 'false' }).Count -gt 0) {
  throw 'AI_ENABLED must be explicitly false in the local environment and process.'
}

$docker = Get-Command docker -ErrorAction SilentlyContinue
if (-not $docker) {
  throw 'Docker CLI is required; no software will be installed by this script.'
}

function Replace-OneMatch {
  param(
    [string]$Text,
    [string]$Pattern,
    [string]$Replacement,
    [string]$Description
  )

  $matches = [regex]::Matches($Text, $Pattern)
  if ($matches.Count -ne 1) {
    throw "Expected one config match for $Description; found $($matches.Count)."
  }
  $regex = [regex]::new($Pattern)
  return $regex.Replace($Text, $Replacement, 1)
}

function Set-ConfigPort {
  param(
    [string]$Text,
    [string]$Key,
    [int]$OldPort,
    [int]$NewPort
  )

  $pattern = '(?m)^(\s*"' + [regex]::Escape($Key) + '"\s*:\s*)' + $OldPort + '(\s*,?\s*)$'
  return Replace-OneMatch -Text $Text -Pattern $pattern -Replacement ('${1}' + $NewPort + '${2}') -Description "$Key port"
}

function Set-MigrationsEnabled {
  param(
    [string]$Text,
    [bool]$Enabled
  )

  $pattern = '(?s)("migrations"\s*:\s*\{[^{}]*?"enabled"\s*:\s*)(true|false)'
  if ($Enabled) {
    $replacement = '${1}true'
  } else {
    $replacement = '${1}false'
  }
  return Replace-OneMatch -Text $Text -Pattern $pattern -Replacement $replacement -Description "migrations.enabled=$Enabled"
}

function New-IsolatedConfigText {
  param(
    [string]$Text,
    [string]$ProjectId,
    [int]$PortBase
  )

  $Text = Replace-OneMatch -Text $Text -Pattern '(?m)^(\s*"project_id"\s*:\s*)"CrimPrep-AI"(\s*,?\s*)$' -Replacement ('${1}"' + $ProjectId + '"${2}') -Description 'project_id'
  $Text = Set-MigrationsEnabled -Text $Text -Enabled $false
  $Text = Set-ConfigPort -Text $Text -Key 'shadow_port' -OldPort 54320 -NewPort $PortBase
  $Text = Set-ConfigPort -Text $Text -Key 'port' -OldPort 54321 -NewPort ($PortBase + 1)
  $Text = Set-ConfigPort -Text $Text -Key 'port' -OldPort 54322 -NewPort ($PortBase + 2)
  $Text = Set-ConfigPort -Text $Text -Key 'port' -OldPort 54329 -NewPort ($PortBase + 9)
  $Text = Set-ConfigPort -Text $Text -Key 'port' -OldPort 54323 -NewPort ($PortBase + 3)
  $Text = Set-ConfigPort -Text $Text -Key 'port' -OldPort 54324 -NewPort ($PortBase + 4)
  $Text = Set-ConfigPort -Text $Text -Key 'inspector_port' -OldPort 8083 -NewPort ($PortBase + 83)
  $Text = Set-ConfigPort -Text $Text -Key 'port' -OldPort 54327 -NewPort ($PortBase + 7)
  return $Text
}

function Get-ConfigPortValues {
  param([string]$Text)

  $matches = [regex]::Matches($Text, '(?m)^\s*"(?<key>port|shadow_port|inspector_port)"\s*:\s*(?<value>\d+)\s*,?\s*$')
  if ($matches.Count -ne 8) {
    throw "Expected eight active Supabase configuration ports; found $($matches.Count)."
  }
  $values = @($matches | ForEach-Object { [int]$_.Groups['value'].Value })
  if (@($values | Where-Object { $_ -lt 1 -or $_ -gt 65535 }).Count -gt 0) {
    throw 'Generated Supabase configuration contains a port outside the valid TCP range.'
  }
  if (@($values | Sort-Object -Unique).Count -ne $values.Count) {
    throw 'Generated Supabase configuration contains duplicate service ports.'
  }
  return $values
}

function Get-LoopbackEndpointSummary {
  param(
    [string]$ApiUrl,
    [string]$DbUrl
  )

  $apiUri = [uri]$ApiUrl
  $dbUri = [uri]$DbUrl
  if ($apiUri.Host -notin @('127.0.0.1', 'localhost') -or
      $dbUri.Host -notin @('127.0.0.1', 'localhost')) {
    throw 'Refusing to continue because the reported Supabase endpoints are not loopback-only.'
  }
  return "Local endpoints verified: API loopback port $($apiUri.Port); database loopback port $($dbUri.Port)."
}

function Assert-LocalDockerDesktop {
  if (-not [string]::IsNullOrWhiteSpace($env:DOCKER_HOST)) {
    throw 'DOCKER_HOST is set; refusing to use an endpoint that may override Docker Desktop.'
  }

  $contextName = (& $docker.Source context show 2>$null)
  if ($LASTEXITCODE -ne 0 -or $contextName.Trim() -ne 'desktop-linux') {
    throw 'The active Docker context must be desktop-linux.'
  }

  $contextEndpoint = (& $docker.Source context inspect $contextName.Trim() --format '{{.Endpoints.docker.Host}}' 2>$null)
  if ($LASTEXITCODE -ne 0 -or $contextEndpoint.Trim() -notmatch '^npipe:////\./pipe/dockerDesktopLinuxEngine$') {
    throw 'The active Docker context is not the local Docker Desktop Linux engine.'
  }

  $engine = (& $docker.Source info --format '{{.OperatingSystem}}|{{.Name}}|{{.OSType}}' 2>$null)
  if ($LASTEXITCODE -ne 0 -or $engine.Trim() -ne 'Docker Desktop|docker-desktop|linux') {
    throw 'Docker engine verification did not identify the local Docker Desktop Linux engine.'
  }
}

function Invoke-SupabaseCliQuietly {
  param([string[]]$Arguments)

  $quotedArguments = @($Arguments | ForEach-Object { '"' + $_.Replace('"', '\"') + '"' })
  $startInfo = New-Object System.Diagnostics.ProcessStartInfo
  $startInfo.FileName = $SupabaseExe
  $startInfo.Arguments = [string]::Join(' ', $quotedArguments)
  $startInfo.UseShellExecute = $false
  $startInfo.CreateNoWindow = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  $process = New-Object System.Diagnostics.Process
  $process.StartInfo = $startInfo
  if (-not $process.Start()) {
    throw 'Could not start the Supabase CLI process.'
  }
  $stdoutTask = $process.StandardOutput.ReadToEndAsync()
  $stderrTask = $process.StandardError.ReadToEndAsync()
  $process.WaitForExit()
  $stdout = $stdoutTask.Result
  $null = $stderrTask.Result
  return [pscustomobject]@{
    ExitCode = $process.ExitCode
    StandardOutput = $stdout
  }
}

function Get-VerifiedMigrationFiles {
  $migrationFiles = @(Get-ChildItem -LiteralPath $migrationsSource -Filter '*.sql' -File | Sort-Object Name)
  $manifestLines = @(Get-Content -LiteralPath $manifestPath)
  $entries = New-Object System.Collections.Generic.List[object]

  foreach ($line in $manifestLines) {
    if ([string]::IsNullOrWhiteSpace($line) -or $line.StartsWith('#')) {
      continue
    }
    if ($line -notmatch '^([0-9a-f]{64})  ([^\\/:*?"<>|]+\.sql)$') {
      throw 'Migration checksum manifest contains an invalid entry.'
    }
    $entries.Add([pscustomobject]@{
      Hash = $Matches[1]
      FileName = $Matches[2]
    })
  }

  if ($migrationFiles.Count -ne 14 -or $entries.Count -ne $migrationFiles.Count) {
    throw 'Expected exactly 14 official migrations and 14 SHA-256 manifest entries.'
  }
  $manifestNames = @($entries | ForEach-Object { $_.FileName })
  if (@($manifestNames | Sort-Object -Unique -CaseSensitive).Count -ne $manifestNames.Count) {
    throw 'Migration checksum manifest contains duplicate file names.'
  }
  $expectedNames = @($migrationFiles | ForEach-Object { $_.Name })
  if (@(Compare-Object -ReferenceObject $expectedNames -DifferenceObject $manifestNames -CaseSensitive).Count -ne 0) {
    throw 'Migration manifest file names do not exactly match the official migration directory.'
  }

  foreach ($entry in $entries) {
    $filePath = Join-Path $migrationsSource $entry.FileName
    $actualHash = (Get-FileHash -LiteralPath $filePath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actualHash -ne $entry.Hash) {
      throw "Migration checksum mismatch: $($entry.FileName)"
    }
  }
  return $migrationFiles
}

function Get-FreePortBlock {
  $offsets = @(0, 1, 2, 3, 4, 7, 9, 83)
  $activeListenerPorts = @(
    [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() |
      ForEach-Object { $_.Port } |
      Sort-Object -Unique
  )
  for ($basePort = 56000; $basePort -le 62000; $basePort += 100) {
    if (@($offsets | Where-Object { ($basePort + $_) -in $activeListenerPorts }).Count -gt 0) {
      continue
    }

    $listeners = New-Object System.Collections.Generic.List[System.Net.Sockets.TcpListener]
    $available = $true
    try {
      foreach ($offset in $offsets) {
        $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, ($basePort + $offset))
        $listener.Start()
        $listeners.Add($listener)
      }
    } catch {
      $available = $false
    } finally {
      foreach ($listener in $listeners) {
        $listener.Stop()
      }
    }
    if ($available) {
      return $basePort
    }
  }
  throw 'Could not reserve an unused local port block for the isolated Supabase stack.'
}

$migrationFiles = @(Get-VerifiedMigrationFiles)
$hardeningMigrationFiles = @($migrationFiles | Where-Object { $_.Name -match '^\d+_phase11_authenticated_privilege_hardening\.sql$' })
if ($hardeningMigrationFiles.Count -ne 1 -or $migrationFiles[-2].Name -ne $hardeningMigrationFiles[0].Name) {
  throw 'Expected authenticated privilege hardening immediately before the final official migration.'
}
$hardeningMigration = $hardeningMigrationFiles[0]
$serviceRoleMigrationFiles = @($migrationFiles | Where-Object { $_.Name -match '^\d+_phase11_service_role_least_privilege_reconciliation\.sql$' })
if ($serviceRoleMigrationFiles.Count -ne 1 -or $migrationFiles[-1].Name -ne $serviceRoleMigrationFiles[0].Name) {
  throw 'Expected the service-role least-privilege reconciliation to be the final official migration.'
}
$serviceRoleMigration = $serviceRoleMigrationFiles[0]
$baseMigrationFiles = @($migrationFiles | Where-Object {
  $_.Name -ne $hardeningMigration.Name -and $_.Name -ne $serviceRoleMigration.Name
})
if ($baseMigrationFiles.Count -ne 12) {
  throw 'Expected 12 base migrations before the two Phase 11 privilege migrations.'
}
Assert-LocalDockerDesktop
if (-not [string]::IsNullOrWhiteSpace($env:SUPABASE_PROJECT_REF)) {
  throw 'SUPABASE_PROJECT_REF is set; refusing to run with a linked cloud project context.'
}

if ($TestConfigTransformations) {
  $testProjectId = 'crimprep-p11-config-test'
  $testPortBase = Get-FreePortBlock
  $transformedText = New-IsolatedConfigText `
    -Text ([System.IO.File]::ReadAllText($configSource)) `
    -ProjectId $testProjectId `
    -PortBase $testPortBase
  $portValues = @(Get-ConfigPortValues -Text $transformedText)
  if ($transformedText -notmatch '(?m)^\s*"project_id"\s*:\s*"crimprep-p11-config-test"\s*,?\s*$' -or
      $transformedText -notmatch '(?s)"migrations"\s*:\s*\{[^{}]*?"enabled"\s*:\s*false') {
    throw 'Project ID or disabled-migration configuration transformation did not produce the expected result.'
  }
  $enabledText = Set-MigrationsEnabled -Text $transformedText -Enabled $true
  if ($enabledText -notmatch '(?s)"migrations"\s*:\s*\{[^{}]*?"enabled"\s*:\s*true') {
    throw 'Migration re-enablement configuration transformation did not produce the expected result.'
  }
  $safeOutput = Get-LoopbackEndpointSummary `
    -ApiUrl "http://127.0.0.1:$($testPortBase + 1)" `
    -DbUrl "postgresql://postgres:DO_NOT_PRINT@127.0.0.1:$($testPortBase + 2)/postgres"
  if ($safeOutput -match 'DO_NOT_PRINT|postgresql://|password|secret|service_role|api[_-]?key') {
    throw 'Diagnostic output contains a credential or credential-bearing URL.'
  }
  Write-Output "Configuration tests passed: manifest=$($migrationFiles.Count) unique/exact; Docker=local Desktop; ports=$($portValues.Count) valid/unique/free; remote-ref override=absent; diagnostics=redacted."
  return
}

$SupabaseExe = (Resolve-Path -LiteralPath $SupabaseExe).Path
$runId = [guid]::NewGuid().ToString('N').Substring(0, 12)
$projectId = "crimprep-p11-$runId"
$workdir = Join-Path $env:TEMP "CrimPrep-AI-Phase11-$runId"
$supabaseDir = Join-Path $workdir 'supabase'
$null = New-Item -ItemType Directory -Path (Join-Path $supabaseDir 'migrations') -Force
Copy-Item -LiteralPath $configSource -Destination (Join-Path $supabaseDir 'config.jsonc')
foreach ($migrationFile in $baseMigrationFiles) {
  Copy-Item -LiteralPath $migrationFile.FullName -Destination (Join-Path $supabaseDir 'migrations')
}

$configPath = Join-Path $supabaseDir 'config.jsonc'
$portBase = Get-FreePortBlock
$configText = New-IsolatedConfigText -Text ([System.IO.File]::ReadAllText($configPath)) -ProjectId $projectId -PortBase $portBase
$portValues = @(Get-ConfigPortValues -Text $configText)
$portValueSet = @($portValues | Sort-Object -Unique)
[System.IO.File]::WriteAllText($configPath, $configText, (New-Object System.Text.UTF8Encoding($false)))

if ((Test-Path -LiteralPath (Join-Path $supabaseDir '.temp\project-ref')) -or
    (-not [string]::IsNullOrWhiteSpace($env:SUPABASE_PROJECT_REF))) {
  throw 'The isolated work directory unexpectedly contains a linked remote project reference.'
}
$dbContainer = "supabase_db_$projectId"
$previousStack = $env:SUPABASE_STACK
$env:SUPABASE_STACK = $projectId

function Invoke-LocalSql {
  param([string]$Sql)

  $output = @($Sql | & $docker.Source exec -i $dbContainer psql -X -q -U postgres -d postgres -v ON_ERROR_STOP=1 -At 2>&1)
  if ($LASTEXITCODE -ne 0) {
    $output | ForEach-Object { Write-Output $_ }
    throw 'Local PostgreSQL command failed.'
  }
  return [string]::Join([Environment]::NewLine, $output)
}

function Invoke-PrivilegeRegression {
  $privilegeTestSql = [System.IO.File]::ReadAllText($privilegeTestPath)
  $privilegeTestSql = $privilegeTestSql.Replace(
    '\ir ../../supabase/migrations/20261204032015_phase11_authenticated_privilege_hardening.sql',
    [System.IO.File]::ReadAllText($privilegeMigrationPath)
  )
  $result = Invoke-LocalSql $privilegeTestSql
  if ($result.Trim() -ne 'phase11_privilege_hardening=passed') {
    throw 'Rollback-only privilege-hardening assertions failed in the disposable local database.'
  }
}

function Invoke-ServiceRoleRegressions {
  $include = '\ir ../../supabase/migrations/20261204065449_phase11_service_role_least_privilege_reconciliation.sql'
  $migrationSql = [System.IO.File]::ReadAllText($serviceRoleMigrationPath)
  $tests = @(
    @{
      Path = $serviceRoleContractPath
      Expected = @('phase11_service_role_least_privilege=passed')
    },
    @{
      Path = $serviceRoleRuntimePath
      Expected = @(
        'phase11_mock_ai_quota_assessments_adaptive_study_plan=passed',
        'phase11_defaults_rls_trigger_owner_isolation_answer_key=passed'
      )
    },
    @{
      Path = $serviceRoleUpsertPath
      Expected = @(
        'phase11_runtime_privilege_operations=passed',
        'phase11_minimal_spaced_repetition_upsert=passed'
      )
    }
  )

  foreach ($test in $tests) {
    $testSql = [System.IO.File]::ReadAllText($test.Path)
    if (-not $testSql.Contains($include)) {
      throw "The service-role regression no longer includes the official migration: $($test.Path)"
    }
    $result = Invoke-LocalSql ($testSql.Replace($include, $migrationSql))
    foreach ($expectedResult in $test.Expected) {
      if (-not $result.Contains($expectedResult)) {
        throw "The service-role regression did not report '$expectedResult': $($test.Path)"
      }
    }
    Write-Output "Service-role regression passed: $([System.IO.Path]::GetFileName($test.Path))"
  }
}

try {
  Write-Output "Starting isolated local stack $projectId with migrations disabled."
  $startResult = Invoke-SupabaseCliQuietly -Arguments @('start', '--workdir', $workdir)
  if ($startResult.ExitCode -ne 0) {
    throw 'Supabase local stack failed to start.'
  }

  $statusResult = Invoke-SupabaseCliQuietly -Arguments @('status', '--workdir', $workdir, '--output', 'json')
  if ($statusResult.ExitCode -ne 0) {
    throw 'Could not read local Supabase status.'
  }
  $status = $statusResult.StandardOutput | ConvertFrom-Json
  $endpointSummary = Get-LoopbackEndpointSummary -ApiUrl $status.API_URL -DbUrl $status.DB_URL
  $statusPorts = @(([uri]$status.API_URL).Port, ([uri]$status.DB_URL).Port)
  if (@($statusPorts | Where-Object { $_ -notin $portValueSet }).Count -gt 0) {
    throw 'Reported local API/database port does not match the isolated configuration.'
  }
  & $docker.Source inspect $dbContainer *> $null
  if ($LASTEXITCODE -ne 0) {
    throw 'Expected isolated local Supabase database container was not found.'
  }
  if (Test-Path -LiteralPath (Join-Path $supabaseDir '.temp\project-ref')) {
    throw 'A linked remote project reference appeared in the isolated work directory.'
  }
  Write-Output 'Cloud project linkage=none; migration target=local.'

  $ledgerExists = Invoke-LocalSql "select (to_regclass('supabase_migrations.schema_migrations') is not null)::text;"
  $ledgerCount = '0'
  if ($ledgerExists.Trim() -eq 'true') {
    $ledgerCount = Invoke-LocalSql 'select count(*)::text from supabase_migrations.schema_migrations;'
    if ($ledgerCount.Trim() -ne '0') {
      throw 'Fresh local migration ledger is not empty; refusing to run bootstrap.'
    }
  }
  $publicObjectCount = Invoke-LocalSql @'
select count(*)::text
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind in ('r', 'p', 'v', 'm', 'f');
'@
  if ($publicObjectCount.Trim() -ne '0') {
    throw "Fresh local public schema is not empty; found $($publicObjectCount.Trim()) relations."
  }

  $bootstrapSql = [System.IO.File]::ReadAllText($bootstrapPath)
  $null = Invoke-LocalSql $bootstrapSql

  $configText = Set-MigrationsEnabled -Text ([System.IO.File]::ReadAllText($configPath)) -Enabled $true
  [System.IO.File]::WriteAllText($configPath, $configText, (New-Object System.Text.UTF8Encoding($false)))

  Write-Output 'Applying the 12 base local migrations with supabase migration up (no --remote option).'
  $migrationResult = Invoke-SupabaseCliQuietly -Arguments @('migration', 'up', '--workdir', $workdir)
  if ($migrationResult.ExitCode -ne 0) {
    throw 'Local migration up failed.'
  }

  $ledgerCount = Invoke-LocalSql 'select count(*)::text from supabase_migrations.schema_migrations;'
  if ($ledgerCount.Trim() -ne '12') {
    throw "Expected 12 base local migration entries; found $($ledgerCount.Trim())."
  }

  Invoke-PrivilegeRegression
  Copy-Item -LiteralPath $hardeningMigration.FullName -Destination (Join-Path $supabaseDir 'migrations')
  Write-Output "Applying final local migration $($hardeningMigration.Name) with supabase migration up (no --remote option)."
  $hardeningResult = Invoke-SupabaseCliQuietly -Arguments @('migration', 'up', '--workdir', $workdir)
  if ($hardeningResult.ExitCode -ne 0) {
    throw 'Local privilege-hardening migration failed.'
  }

  $ledgerCount = Invoke-LocalSql 'select count(*)::text from supabase_migrations.schema_migrations;'
  if ($ledgerCount.Trim() -ne '13') {
    throw "Expected 13 local migration entries after authenticated privilege hardening; found $($ledgerCount.Trim())."
  }
  Invoke-PrivilegeRegression
  Copy-Item -LiteralPath $serviceRoleMigration.FullName -Destination (Join-Path $supabaseDir 'migrations')
  Write-Output "Applying final local migration $($serviceRoleMigration.Name) with supabase migration up (no --remote option)."
  $serviceRoleResult = Invoke-SupabaseCliQuietly -Arguments @('migration', 'up', '--workdir', $workdir)
  if ($serviceRoleResult.ExitCode -ne 0) {
    throw 'Local service-role least-privilege reconciliation migration failed.'
  }

  $ledgerCount = Invoke-LocalSql 'select count(*)::text from supabase_migrations.schema_migrations;'
  if ($ledgerCount.Trim() -ne '14') {
    throw "Expected 14 local migration entries; found $($ledgerCount.Trim())."
  }
  Invoke-ServiceRoleRegressions

  $probeNames = @(
    "phase11_rls_table_$runId",
    "phase11_rls_ctas_$runId",
    "phase11_rls_into_$runId",
    "phase11_rls_partitioned_$runId",
    "phase11_rls_partition_$runId"
  )
  $probeResult = Invoke-LocalSql @"
begin;
create table public.$($probeNames[0]) (id integer primary key);
create table public.$($probeNames[1]) as select 1::integer as id;
select 1::integer as id into public.$($probeNames[2]);
create table public.$($probeNames[3]) (id integer) partition by range (id);
create table public.$($probeNames[4]) partition of public.$($probeNames[3])
  for values from (0) to (10);
select (count(*) = 5 and bool_and(c.relrowsecurity))::text
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = any(array[
  '$($probeNames[0])', '$($probeNames[1])', '$($probeNames[2])',
  '$($probeNames[3])', '$($probeNames[4])'
]);
rollback;
"@
  if ($probeResult.Trim() -ne 'true') {
    throw 'Automatic RLS activation probe failed for CREATE TABLE/AS, SELECT INTO, or partitioned tables.'
  }

  $snapshotSql = [System.IO.File]::ReadAllText($snapshotPath)
  $snapshotJson = Invoke-LocalSql $snapshotSql
  $null = $snapshotJson | ConvertFrom-Json
  [System.IO.File]::WriteAllText(
    (Join-Path $workdir 'local-schema-snapshot.json'),
    ($snapshotJson + [Environment]::NewLine),
    (New-Object System.Text.UTF8Encoding($false))
  )

  Write-Output "Fresh local initialization passed; migration entries=$($ledgerCount.Trim())/14; RLS probes=5/5; privilege and runtime regressions=passed/rollback-only."
  Write-Output $endpointSummary
  Write-Output "Work directory and running isolated stack retained at $workdir for inspection."
} catch {
  Write-Warning "Local initialization stopped safely. Inspect the retained local work directory: $workdir"
  throw
} finally {
  if ($null -eq $previousStack) {
    Remove-Item Env:SUPABASE_STACK -ErrorAction SilentlyContinue
  } else {
    $env:SUPABASE_STACK = $previousStack
  }
}
