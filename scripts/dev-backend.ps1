Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$beDir = Join-Path $PSScriptRoot "..\backend"
$py = Join-Path $beDir "venv\Scripts\python.exe"
if (-not (Test-Path $py)) { $py = "python" }
Set-Location $beDir
& $py -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
