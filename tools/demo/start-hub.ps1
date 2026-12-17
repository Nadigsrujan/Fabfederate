<#
  FabFederate hub: API + web app for this laptop, other laptops and phones on the same Wi-Fi.
  Usage (from anywhere):  powershell -ExecutionPolicy Bypass -File tools\demo\start-hub.ps1 [-Port 8000] [-Reset]
#>
param([int]$Port = 8000, [switch]$Reset, [switch]$SkipBuild)
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Set-Location $root
$env:FLWR_TELEMETRY_ENABLED = "0"; $env:PYTHONIOENCODING = "utf-8"
$python = Join-Path $root ".venv\Scripts\python.exe"

if (-not (Test-Path $python)) {
  Write-Host "Creating Python environment (first run only, a few minutes)..." -ForegroundColor Cyan
  if (Get-Command py -ErrorAction SilentlyContinue) { py -3.12 -m venv .venv } else { python -m venv .venv }
  & $python -m pip install --upgrade pip | Out-Null
  & $python -m pip install -r requirements.txt
  & $python -m pip install --no-deps --no-build-isolation -e .
}

if (-not $SkipBuild) {
  if (-not (Test-Path "frontend\node_modules")) { Write-Host "Installing web app packages..." -ForegroundColor Cyan; npm --prefix frontend ci }
  Write-Host "Building the web app..." -ForegroundColor Cyan
  npm --prefix frontend run build
}

if ($Reset) { & $python -m fabfederate portal reset } else { & $python -m fabfederate portal init }

Write-Host ""
Write-Host "If phones or the client laptop cannot connect, allow the port once (admin PowerShell):" -ForegroundColor Yellow
Write-Host "  New-NetFirewallRule -DisplayName 'FabFederate $Port' -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Private" -ForegroundColor Yellow
Write-Host "Studio (creators):  http://127.0.0.1:$Port/#/studio" -ForegroundColor Green
Write-Host "Client portal:      http://127.0.0.1:$Port/#/client" -ForegroundColor Green
& $python -m fabfederate serve --host 0.0.0.0 --port $Port
