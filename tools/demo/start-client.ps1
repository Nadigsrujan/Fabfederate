<#
  FabFederate client laptop. Connects to a hub started with start-hub.ps1 on another laptop.
  Usage:  powershell -ExecutionPolicy Bypass -File tools\demo\start-client.ps1 -Hub 192.168.1.20 [-Port 8000] [-Local]
  Default: checks the hub and opens the client portal in the browser (nothing to install).
  -Local:  runs this clone's web app locally (needs Node.js) and sends all data requests to the hub.
#>
param([Parameter(Mandatory = $true)][string]$Hub, [int]$Port = 8000, [switch]$Local)
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$hubUrl = "http://${Hub}:$Port"
try {
  $meta = Invoke-RestMethod "$hubUrl/api/portal/meta" -TimeoutSec 5
  Write-Host "Connected to hub $hubUrl (model v$($meta.deployed_version) in service)." -ForegroundColor Green
} catch {
  Write-Host "Cannot reach $hubUrl. Check: same Wi-Fi, hub running, firewall rule on the hub (see start-hub output)." -ForegroundColor Red
  exit 1
}
if (-not $Local) { Start-Process "$hubUrl/#/client"; exit 0 }
Set-Location (Join-Path $root "frontend")
if (-not (Test-Path "node_modules")) { npm ci }
$env:VITE_API_TARGET = $hubUrl
$ip = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -match "^(192\.168|10\.|172\.(1[6-9]|2[0-9]|3[01]))" -and $_.PrefixOrigin -ne "WellKnown" } | Select-Object -First 1).IPAddress
if ($ip) { $env:VITE_LAN_HOST = $ip }
Write-Host "Client portal on this laptop: http://127.0.0.1:5173/#/client  (phones: http://${ip}:5173/#/client)" -ForegroundColor Green
npm run dev:lan
