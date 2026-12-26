Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$beDir = Join-Path $root "backend"
$feDir = Join-Path $root "frontend"
$py = Join-Path $beDir "venv\Scripts\python.exe"
if (-not (Test-Path $py)) { $py = "python" }

Write-Host "=== 1. Backend pytest ==="
Set-Location $beDir
& $py -m pytest -v
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== 2. Frontend tests ==="
Set-Location $feDir
npm test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== 3. Frontend lint (oxlint) ==="
npm run lint
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== 4. Frontend production build ==="
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== 5. Python <-> JS Catalog Parity ==="
Set-Location $root
@'
import json, subprocess, sys
sys.path.insert(0, "backend")
from app.core.location_engine.destinations import SOUTH_INDIA_DESTINATIONS as PY_DEST
js_code = "import { SOUTH_INDIA_DESTINATIONS } from './frontend/src/data/destinations.js'; console.log(JSON.stringify(SOUTH_INDIA_DESTINATIONS));"
js_out = subprocess.check_output(["node", "--input-type=module", "-e", js_code], text=True)
JS_DEST = json.loads(js_out)
assert len(PY_DEST) == len(JS_DEST), f"Count mismatch: PY={len(PY_DEST)} JS={len(JS_DEST)}"
assert [d["name"] for d in PY_DEST] == [d["name"] for d in JS_DEST], "Catalog name mismatch!"
print(f"CATALOG_PARITY_OK: {len(PY_DEST)} entries matched identically")
'@ | & $py -
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "=== 6. Cloudflare Dist Check ==="
foreach ($f in @("_redirects", "_headers", "index.html")) {
  $fp = Join-Path $feDir "dist\$f"
  if (-not (Test-Path $fp)) { Write-Error "Missing $fp"; exit 1 }
}
$html = Get-Content (Join-Path $feDir "dist\index.html") -Raw
if ($html -match "jspdf|html2canvas") {
  Write-Error "PDF chunk should be lazy-loaded, not referenced in index.html!"
  exit 1
}
Write-Host "DIST_CHECK_OK: _redirects, _headers, index.html present; jsPDF lazy-loaded"
Write-Host "ALL CHECKS PASSED"
