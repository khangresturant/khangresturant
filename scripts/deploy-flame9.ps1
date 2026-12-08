# Pehle wala deploy — PowerShell se chalao:
#   .\scripts\deploy-flame9.ps1
#   .\scripts\deploy-flame9.ps1 -DockerBuild
param(
  [switch]$DockerBuild,
  [switch]$Full
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

$envFile = Join-Path (Get-Location) ".env.local"
if (Test-Path $envFile) {
  Get-Content $envFile | ForEach-Object {
    $line = $_.Trim()
    if (-not $line -or $line.StartsWith("#")) { return }
    if ($line -match '^DEPLOY_(HOST|USER|PASS)=(.*)$') {
      $val = $matches[2].Trim().Trim('"').Trim("'")
      Set-Item -Path "env:DEPLOY_$($matches[1])" -Value $val
    }
  }
}

if (-not $env:DEPLOY_PASS) {
  Write-Error "DEPLOY_PASS missing — .env.local mein DEPLOY_PASS set karo"
}

$env:DEPLOY_USER = if ($env:DEPLOY_USER) { $env:DEPLOY_USER } else { "falconswift-flame9" }
$env:DEPLOY_HOST = if ($env:DEPLOY_HOST) { $env:DEPLOY_HOST } else { "31.97.215.18" }

if ($Full) {
  node scripts/run-deploy-with-env.mjs --full
} elseif ($DockerBuild) {
  node scripts/run-deploy-with-env.mjs --docker-build
} else {
  node scripts/run-deploy-with-env.mjs
}