$ErrorActionPreference = "Stop"

# Safe, read-only Instance A diagnostics. Never print Docker Config.Env,
# Kong's declarative config, Supabase CLI status output, or connection strings.
$containers = @(
  "supabase_kong_crimprep-p11-20880fed9979",
  "supabase_rest_crimprep-p11-20880fed9979",
  "supabase_auth_crimprep-p11-20880fed9979",
  "supabase_storage_crimprep-p11-20880fed9979",
  "supabase_db_crimprep-p11-20880fed9979",
  "supabase_studio_crimprep-p11-20880fed9979"
)

foreach ($name in $containers) {
  $summary = & docker inspect --format '{{.Name}}|{{.State.Status}}|{{.Config.Image}}' $name 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $summary) {
    Write-Output "$name state=unavailable"
    continue
  }

  $parts = $summary.Trim().TrimStart("/").Split("|")
  $publishedPorts = @(& docker port $name 2>$null)
  if ($LASTEXITCODE -ne 0) { $publishedPorts = @() }
  $safePorts = @($publishedPorts | Where-Object { $_ -match '^\d+/(tcp|udp) -> (\[::\]|[0-9a-fA-F:.]+):\d+$' })
  $portsText = if ($safePorts.Count -gt 0) { $safePorts -join ";" } else { "none" }

  [pscustomobject]@{
    Container = $parts[0]
    State = $parts[1]
    Image = $parts[2]
    Project = "crimprep-p11-20880fed9979"
    PublishedPorts = $portsText
  }
}
