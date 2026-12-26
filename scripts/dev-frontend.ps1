Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$feDir = Join-Path $PSScriptRoot "..\frontend"
Set-Location $feDir
npm run dev
