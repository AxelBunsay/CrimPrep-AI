$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$containerName = 'supabase_db_crimprep-p11-20880fed9979'
$migrationPath = Join-Path $repositoryRoot 'supabase\migrations\20261204065449_phase11_service_role_least_privilege_reconciliation.sql'
$database = 'postgres'

$branch = (& git -C $repositoryRoot branch --show-current).Trim()
if ($LASTEXITCODE -ne 0 -or $branch -ne 'development') {
  throw 'This local validation runner is restricted to the development branch.'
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
if (-not [string]::IsNullOrWhiteSpace($env:SUPABASE_PROJECT_REF)) {
  throw 'A cloud project reference is set in the process; refusing database access.'
}
if (Test-Path -LiteralPath (Join-Path $repositoryRoot 'supabase\.temp\project-ref')) {
  throw 'The repository Supabase workspace has a linked project reference; refusing database access.'
}

$docker = Get-Command docker -ErrorAction SilentlyContinue
if (-not $docker) {
  throw 'Docker CLI is required; this runner does not install software.'
}
$contextName = (& $docker.Source context show 2>$null)
if ($LASTEXITCODE -ne 0 -or $contextName.Trim() -ne 'desktop-linux') {
  throw 'The active Docker context is not the local Docker Desktop Linux engine.'
}
$contextEndpoint = (& $docker.Source context inspect $contextName.Trim() --format '{{.Endpoints.docker.Host}}' 2>$null)
if ($LASTEXITCODE -ne 0 -or $contextEndpoint.Trim() -notmatch '^npipe:////\./pipe/dockerDesktopLinuxEngine$') {
  throw 'The active Docker context does not target the local Desktop engine.'
}
$engine = (& $docker.Source info --format '{{.OperatingSystem}}|{{.Name}}|{{.OSType}}' 2>$null)
if ($LASTEXITCODE -ne 0 -or $engine.Trim() -ne 'Docker Desktop|docker-desktop|linux') {
  throw 'Docker engine verification did not identify local Docker Desktop.'
}

$container = (& $docker.Source inspect --format '{{.Name}}|{{.State.Health.Status}}' $containerName 2>$null)
if ($LASTEXITCODE -ne 0 -or $container.Trim() -ne "/$containerName|healthy") {
  throw 'The exact disposable Phase 11 PostgreSQL container is not healthy.'
}
if (-not (Test-Path -LiteralPath $migrationPath -PathType Leaf)) {
  throw 'The official local reconciliation migration is missing.'
}

function Invoke-LocalSql {
  param([Parameter(Mandatory = $true)][string]$Sql)

  $output = @($Sql | & $docker.Source exec -i $containerName psql -X -U postgres -d $database -v ON_ERROR_STOP=1 -At 2>&1)
  $exitCode = $LASTEXITCODE
  foreach ($line in $output) {
    Write-Host $line
  }
  if ($exitCode -ne 0) {
    throw "Local PostgreSQL command failed with exit code $exitCode."
  }
  return ($output -join "`n").Trim()
}

$preflight = @'
do $phase11_runner_preflight$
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
end;
$phase11_runner_preflight$;
'@
Invoke-LocalSql $preflight | Out-Null

$baselineDefaults = Invoke-LocalSql @'
select coalesce(string_agg(
  concat_ws(':', d.defaclnamespace::text, d.defaclobjtype::text, d.defaclacl::text),
  ';' order by d.defaclnamespace, d.defaclobjtype
), '')
from pg_catalog.pg_default_acl d
where d.defaclrole = 'postgres'::regrole;
'@

$testPaths = @(
  'tests\integration\phase11-service-role-reconciliation-local.sql',
  'tests\integration\phase11-service-role-least-privilege-postgres.sql',
  'tests\integration\phase11-service-role-runtime-local.sql'
)
$include = '\ir ../../supabase/migrations/20261204065449_phase11_service_role_least_privilege_reconciliation.sql'
$migrationSql = [System.IO.File]::ReadAllText($migrationPath)
foreach ($relativePath in $testPaths) {
  $testPath = Join-Path $repositoryRoot $relativePath
  $testSql = [System.IO.File]::ReadAllText($testPath)
  if (-not $testSql.Contains($include)) {
    throw "The local test no longer contains its expected proposal include: $relativePath"
  }
  Write-Host "Running $relativePath against the disposable local database."
  Invoke-LocalSql ($testSql.Replace($include, $migrationSql)) | Out-Null
}

$finalChecks = @'
do $phase11_runner_postflight$
declare
  migration_count integer;
  rls_count integer;
  app_limit integer;
  user_limit integer;
begin
  select count(*) into migration_count from supabase_migrations.schema_migrations;
  if migration_count <> 14 then
    raise exception 'The disposable migration ledger changed from 14 entries';
  end if;
  select count(*) into rls_count
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity;
  if rls_count <> 42 then raise exception 'The application RLS baseline changed'; end if;

  select q.app_limit, q.user_limit into app_limit, user_limit
  from public.ai_quota_config q where q.id = true;
  if app_limit <> 20 or user_limit <> 5 then
    raise exception 'The original AI quota limits were not restored';
  end if;
  if exists (select 1 from auth.users where email like 'phase11-%@example.test')
    or exists (select 1 from public.review_sessions where title like 'Phase 11%')
    or exists (select 1 from public.ai_generation_jobs where source_fingerprint like 'phase11-%')
    or to_regclass('public.phase11_default_table_probe') is not null
    or to_regclass('public.phase11_default_sequence_probe') is not null
    or to_regprocedure('public.phase11_default_function_probe()') is not null then
    raise exception 'Synthetic fixtures or default-ACL probes persisted after rollback';
  end if;
end;
$phase11_runner_postflight$;
'@
Invoke-LocalSql $finalChecks | Out-Null

$finalDefaults = Invoke-LocalSql @'
select coalesce(string_agg(
  concat_ws(':', d.defaclnamespace::text, d.defaclobjtype::text, d.defaclacl::text),
  ';' order by d.defaclnamespace, d.defaclobjtype
), '')
from pg_catalog.pg_default_acl d
where d.defaclrole = 'postgres'::regrole;
'@
if ($finalDefaults -ne $baselineDefaults) {
  throw 'Postgres default privileges changed despite rollback-only tests.'
}

Write-Host 'Phase 11 least-privilege local validation passed; all test transactions rolled back.'
