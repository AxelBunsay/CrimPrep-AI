$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location -LiteralPath $projectRoot
. (Join-Path $PSScriptRoot "activate-node.ps1")

$expectedUrl = "http://127.0.0.1:58090"
$expectedSiteUrl = "http://127.0.0.1:3000"
$composeProject = "crimprep-restored-20261212"
$gatewayContainer = "$composeProject-api-gw-1"
$restContainer = "$composeProject-rest-1"
$authContainer = "$composeProject-auth-1"
$storageContainer = "$composeProject-storage-1"
$databaseContainer = "$composeProject-db-1"
$poolerContainer = "$composeProject-supavisor-1"
$provisioningPath = Join-Path $env:LOCALAPPDATA "CrimPrepAI\Recovery\restored-instance-a-20261212\docker\.env"

function Read-LocalEnvironment {
  param([Parameter(Mandatory = $true)][string]$Path)

  $values = @{}
  foreach ($line in Get-Content -LiteralPath $Path) {
    if ($line -match '^\s*([^#\s][^=]*)=(.*)$') {
      $name = $Matches[1].Trim()
      $value = $Matches[2].Trim()
      if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) {
        $value = $value.Substring(1, $value.Length - 2)
      }
      $values[$name] = $value
    }
  }
  return $values
}

function Assert-Container {
  param([Parameter(Mandatory = $true)][string]$Name, [switch]$RequireHealthy)

  $raw = & docker inspect --type=container $Name 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $raw) { throw "Required restored Supabase container is unavailable: $Name" }
  $container = ($raw -join "`n") | ConvertFrom-Json
  $item = $container[0]
  $projectLabel = $item.Config.Labels.PSObject.Properties['com.docker.compose.project'].Value
  if ($item.Name.TrimStart('/') -ne $Name -or $projectLabel -ne $composeProject) {
    throw "Restored Supabase container identity failed validation: $Name"
  }
  if ($item.State.Status -ne "running" -or ($RequireHealthy -and $item.State.Health.Status -ne "healthy")) {
    throw "Required restored Supabase container is not healthy: $Name"
  }
  return $item
}

function Assert-LoopbackPort {
  param([Parameter(Mandatory = $true)]$Container, [Parameter(Mandatory = $true)][string]$ContainerPort, [Parameter(Mandatory = $true)][string]$HostPort)

  $bindings = $Container.HostConfig.PortBindings.PSObject.Properties["$ContainerPort/tcp"].Value
  if (-not $bindings -or $bindings.Count -ne 1 -or $bindings[0].HostIp -ne "127.0.0.1" -or $bindings[0].HostPort -ne $HostPort) {
    throw "Container port $ContainerPort does not have the exact loopback-only binding on $HostPort."
  }
}

function Assert-ProtectedConfiguration {
  param([Parameter(Mandatory = $true)][string]$Path)

  $acl = Get-Acl -LiteralPath $Path
  $broadSids = @("S-1-1-0", "S-1-5-11", "S-1-5-32-545")
  foreach ($rule in $acl.GetAccessRules($true, $true, [System.Security.Principal.SecurityIdentifier])) {
    if (($rule.AccessControlType -eq [System.Security.AccessControl.AccessControlType]::Allow) -and ($rule.IdentityReference.Value -in $broadSids) -and (($rule.FileSystemRights -band [System.Security.AccessControl.FileSystemRights]::ReadData) -ne 0)) {
      throw "The secured provisioning configuration has broad read access: $Path"
    }
  }
}

$environmentPath = Join-Path $projectRoot ".env.local"
if (-not (Test-Path -LiteralPath $environmentPath -PathType Leaf)) {
  throw "The local application environment file is missing."
}
if (-not (Test-Path -LiteralPath $provisioningPath -PathType Leaf)) { throw "The secured restored provisioning configuration is missing." }
Assert-ProtectedConfiguration -Path $provisioningPath
$settings = Read-LocalEnvironment -Path $environmentPath
$provisioning = Read-LocalEnvironment -Path $provisioningPath
$publishableKey = $settings["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]
if (($settings["NEXT_PUBLIC_SUPABASE_URL"] -ne $expectedUrl) -or (-not $publishableKey) -or ($publishableKey -cne $provisioning["SUPABASE_PUBLISHABLE_KEY"])) {
  throw "The local environment is not configured for the verified restored Supabase endpoint."
}
if ($settings["NEXT_PUBLIC_SITE_URL"] -ne $expectedSiteUrl) {
  throw "The local application URL must be $expectedSiteUrl."
}
if ($settings["SUPABASE_SERVICE_ROLE_KEY"] -cne $provisioning["SERVICE_ROLE_KEY"]) {
  throw "The server-only Supabase service credential does not match the secured restored configuration."
}
if (($settings["AI_ENABLED"] -ne "false") -or ($settings["AI_EXTERNAL_REQUESTS_ENABLED"] -ne "false") -or $settings["OPENAI_API_KEY"]) {
  throw "AI and external provider requests must remain disabled for this local startup procedure."
}

$expectedEnvironment = @{
  NEXT_PUBLIC_SUPABASE_URL = $expectedUrl
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = $publishableKey
  SUPABASE_SERVICE_ROLE_KEY = $settings["SUPABASE_SERVICE_ROLE_KEY"]
  NEXT_PUBLIC_SITE_URL = $expectedSiteUrl
  AI_ENABLED = "false"
  AI_EXTERNAL_REQUESTS_ENABLED = "false"
  OPENAI_API_KEY = ""
}
foreach ($name in $expectedEnvironment.Keys) {
  $inheritedValue = [Environment]::GetEnvironmentVariable($name, "Process")
  if ($null -ne $inheritedValue -and $inheritedValue -cne $expectedEnvironment[$name]) {
    throw "Conflicting inherited configuration for $name. Clear it or align it with .env.local before startup."
  }
}

$runningOriginalA = & docker ps --filter "name=crimprep-p11-20880fed9979" --format '{{.Names}}' 2>$null
if ($LASTEXITCODE -ne 0 -or $runningOriginalA) { throw "Original Instance A must remain stopped." }
$database = Assert-Container -Name $databaseContainer -RequireHealthy
$rest = Assert-Container -Name $restContainer -RequireHealthy
$auth = Assert-Container -Name $authContainer -RequireHealthy
$storage = Assert-Container -Name $storageContainer -RequireHealthy
$gateway = Assert-Container -Name $gatewayContainer -RequireHealthy
$pooler = Assert-Container -Name $poolerContainer -RequireHealthy

Assert-LoopbackPort -Container $gateway -ContainerPort "8000" -HostPort "58090"
Assert-LoopbackPort -Container $pooler -ContainerPort "5432" -HostPort "58091"
foreach ($item in @($database, $rest, $auth, $storage, $gateway, $pooler)) {
  $networks = @($item.NetworkSettings.Networks.PSObject.Properties.Name)
  if ($networks.Count -ne 1 -or $networks[0] -ne "${composeProject}_default") { throw "Restored service has an unexpected Docker network: $($item.Name)" }
}

$apiContainers = & docker ps -a --filter "publish=58094" --format '{{.Names}}' 2>$null
if ($LASTEXITCODE -ne 0 -or $apiContainers) { throw "Port 58094 must remain unused by the restored project." }
$listeners58094 = Get-NetTCPConnection -State Listen -LocalPort 58094 -ErrorAction SilentlyContinue
if ($listeners58094) { throw "Port 58094 is occupied; refusing startup." }

$health = Invoke-WebRequest -UseBasicParsing -Uri "$expectedUrl/auth/v1/health" -Headers @{ apikey = $publishableKey } -TimeoutSec 10
if ([int]$health.StatusCode -ne 200) { throw "The restored Supabase Auth API health check did not pass." }

$listeners = Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue
if ($listeners) {
  $processIds = ($listeners.OwningProcess | Sort-Object -Unique) -join ", "
  throw "Port 3000 is already occupied by process ID(s) $processIds. Stop the existing app server, then rerun this script."
}

$env:NEXT_PUBLIC_SUPABASE_URL = $expectedUrl
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = $publishableKey
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = $null
$env:SUPABASE_SERVICE_ROLE_KEY = $settings["SUPABASE_SERVICE_ROLE_KEY"]
$env:NEXT_PUBLIC_SITE_URL = $expectedSiteUrl
$env:AI_ENABLED = "false"
$env:AI_EXTERNAL_REQUESTS_ENABLED = "false"
$env:OPENAI_API_KEY = $null

Write-Output "Restored Supabase verified: API 127.0.0.1:58090, PostgreSQL pooler 127.0.0.1:58091, Auth and PostgREST healthy, AI disabled."
Write-Output "Starting CrimPrep AI on http://127.0.0.1:3000 with the verified restored environment."
& npm run dev -- -H 127.0.0.1 -p 3000
