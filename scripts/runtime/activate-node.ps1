# Dot-source from the repository root to activate the verified per-user runtime
# in the current PowerShell process only:
#   . .\scripts\runtime\activate-node.ps1
$ErrorActionPreference = "Stop"

$runtimeRoot = Join-Path $env:LOCALAPPDATA "Programs\CrimPrepAI\node-v26.15.0"
$nodeExecutable = Join-Path $runtimeRoot "node.exe"
$npmExecutable = Join-Path $runtimeRoot "npm.cmd"

if (-not (Test-Path -LiteralPath $nodeExecutable -PathType Leaf)) {
  throw "Verified project Node runtime was not found at the expected per-user path."
}
if (-not (Test-Path -LiteralPath $npmExecutable -PathType Leaf)) {
  throw "Bundled npm executable was not found beside the verified Node runtime."
}

$nodeVersion = (& $nodeExecutable --version).Trim()
$npmVersion = (& $npmExecutable --version).Trim()
if ($nodeVersion -ne "v26.15.0" -or $npmVersion -ne "11.21.3") {
  throw "Project runtime version verification failed (Node $nodeVersion, npm $npmVersion)."
}

$env:PATH = "$runtimeRoot;$env:PATH"
$resolvedNode = (Get-Command node -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$resolvedNpm = (Get-Command npm -ErrorAction Stop).Source
$resolvedNpmFullPath = [IO.Path]::GetFullPath($resolvedNpm)
$runtimePrefix = [IO.Path]::GetFullPath($runtimeRoot) + [IO.Path]::DirectorySeparatorChar
if (([IO.Path]::GetFullPath($resolvedNode) -ne [IO.Path]::GetFullPath($nodeExecutable)) -or (-not $resolvedNpmFullPath.StartsWith($runtimePrefix, [StringComparison]::OrdinalIgnoreCase))) {
  throw "PowerShell did not resolve Node and npm from the verified project runtime."
}

Write-Output "Project runtime active for this PowerShell process: Node $nodeVersion, npm $npmVersion."
Write-Output "Node: $resolvedNode"
Write-Output "npm: $resolvedNpm"
