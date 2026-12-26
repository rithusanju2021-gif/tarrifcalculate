# Rithish Tours & Travels — V3.0 Independent Source Code Audit

**Target Project:** Rithish Tours & Travels — Vehicle Distance & Tour Tariff Calculator (V3.0)  
**Workspace:** `c:\Users\Rithish.M\Downloads\RTTTarrif`  
**Audit Date:** 2026-12-26  
**Audit Mode:** **AUDIT ONLY** (zero existing source files modified, deleted, renamed, or overwritten; zero dependencies installed; zero deployments performed; business website `https://rithishtoursandtravels.in/` untouched)  
**Deliverable:** `RTT_V3_FINAL_INDEPENDENT_AUDIT.md`

> [!IMPORTANT]
> This report is strictly independent. Every score, finding, and test result below comes solely from inspecting the actual source files on disk and executing live verification commands during this audit. Prior V2/V3 upgrade claims were **not** trusted without direct verification. Visual browser testing at 320px–1920px could **not** be executed because Chrome remote debugging (`DevToolsActivePort`) was unavailable and is explicitly marked **`NOT TESTED`**.

---

## 1. Executive Summary

The V3.0 codebase is a clean, stateless React 19 + Vite 8 + Zustand frontend paired with a Python FastAPI + Pydantic v2 + ReportLab backend. Core arithmetic parity between the Python `Decimal` engine and the JavaScript `BigInt` integer-paise engine is genuinely strong: **all 19 backend pytest tests, all 13 Node.js tests, all 13 adversarial fuzz cases, and all 6 step-by-step worked examples matched bit-for-bit (0 paise mismatches)**. `npm run lint` (`oxlint`) reported **0 errors and 0 warnings**, `npm audit --omit=dev` reported **0 vulnerabilities**, and `npm run build` succeeded in **912 ms**.

However, independent source inspection and live API probing uncovered **real, reproducible defects** that were missed by the existing automated test suite — most notably **0 `CRITICAL`**, **5 `HIGH`**, **14 `MEDIUM`**, and **12 `LOW`** findings across tariff persistence, cross-output quotation consistency, geographic coordinate integrity, rate-limit security, mobile dropdown positioning, and Cloudflare Pages deployment configuration.

**Overall Readiness Verdict:** **CONDITIONALLY READY (76.9 / 100 weighted)** — suitable for internal/staging use immediately, **not** yet recommended for unmonitored public production release until the 5 `HIGH` issues (coordinate corruption on multi-day halt sync/`addDay`, `0 → 250` reload overwrite, WhatsApp/PDF/Preview multi-day omissions & rounding contradiction, and `X-Forwarded-For` rate-limit bypass) and Cloudflare Pages `_redirects`/`_headers` files are addressed.

### Summary by Severity

| Severity | Count | Key Highlights |
| --- | :---: | --- |
| **CRITICAL** | 0 | No remote code execution, credential leak, SQL injection, or broken core arithmetic engine found |
| **HIGH** | 5 | Multi-day halt/addDay coordinate corruption; `included_km=0` / `min_km_per_day=0` silent revert to `250`; WhatsApp/PDF/Preview omitting `min_day_adjustment` & package charges on multi-day tours; 1-decimal rounding mismatch in WhatsApp/PDF vs 2-decimal formula; `X-Forwarded-For` rate-limit spoofing bypass |
| **MEDIUM** | 14 | Unbounded 500 KB `details` dict; unbounded rate-limiter IP dict; missing `Other` package charge UI + unclamped negative inputs in Multi-Day; `hasValidCoordinates({lat:'',lng:''})` returning `true`; `LocationInput` hardcoded `top: 44px` on mobile; missing `public/_redirects`/`_headers` for Cloudflare Pages; eager static `jsPDF` import; incomplete `validateConfigBackup` + missing file-size cap; etc. |
| **LOW** | 12 | `wa.me` missing India `+91` prefix; Nominatim dropping `district`; `parseToScaledBigInt` scientific/comma edge cases; missing `aria-controls`/`htmlFor`/focus traps; stale Django packages in local `backend/venv`; `oxlint` vs ESLint gap; version drift (`2.0` user agent); etc. |
| **PASSED** | Core | PY ↔ JS exact paise parity, 102-entry catalog match, zero-straight-line fallback, XML escaping in ReportLab, production wildcard CORS guard, `npm audit` 0 CVEs |
| **NOT TESTED** | 2 areas | Live visual browser rendering (320px–1920px) & Python CVE scan (`pip-audit`) |

---

## 2. Actual Project Architecture

Verified directly from disk (`96` files across `backend/app`, `backend/tests`, and `src`, plus root deployment/config files):

| Layer | Verified Technology & Key Files | Notes |
| --- | --- | --- |
| **Frontend** | React `19.3.1`, Vite `8.3.5` (CLI reported `vite v8.4.6`), Zustand `5.0.16`, Axios `1.21.0`, `jspdf` `4.2.1`, `lucide-react` `1.66.0`, Custom CSS variables (`src/index.css`) | JavaScript ESM (`"type": "module"`). **Linting uses `oxlint` `1.89.0`, not ESLint.** |
| **Backend** | Python `3.10` (local venv), FastAPI (`>=0.115,<1.0`), Pydantic v2 (`>=2.9,<3.0`), `httpx`, `reportlab`, `python-dotenv`, `uvicorn[standard]` | Stateless REST API (`backend/app/main.py`). No permanent database. |
| **Routing / Geo** | Local 102-entry South India catalog (`src/data/destinations.js`, `backend/app/core/destinations.py`) + OSRM `/route/v1/driving/` & `/table/v1/driving/` + Nominatim `/search` | Replaceable provider interfaces (`RoutingProvider`, `GeocodingProvider`). |
| **Browser Storage** | `localStorage` (`rtt_vehicles_v2`, settings, theme) & `sessionStorage` (`rtt_active_tab_v2`, `rtt_oneday_session_v2`, `rtt_multiday_session_v2`, history) | Wrapped by `src/utils/storage.js` with `QuotaExceededError` / private-mode listener banner. |
| **Repo State** | Git working tree contains uncommitted V2/V3 edits and deletions of legacy Django files vs initial commit `8c9a572` | Local `backend/venv/` still contains leftover Django-era packages (not in `backend/requirements.txt`). |

### Key API Surface (`backend/app/routers/`)

- `GET /api/health` — status, version, providers, cache stats, timestamp (`health.py`)
- `GET /api/vehicles/defaults` — default vehicle fleet JSON (`vehicles.py`)
- `GET /api/routing/geocode?q=&mode=autocomplete|search&limit=` — local catalog or explicit Nominatim lookup (`routing.py`)
- `POST /api/routing/leg` — single driving leg (supports `alternatives: bool`) (`routing.py`)
- `POST /api/routing/multi` — multi-stop driving route + manual overrides (`routing.py`)
- `POST /api/routing/optimize` — OSRM `/table/v1/driving/` stop-order suggestion (`routing.py`)
- `POST /api/calculator/oneday` & `POST /api/calculator/multiday` — server-side tariff calculation (`calculator.py`)
- `POST /api/exports/pdf` & `POST /api/exports/whatsapp` — ReportLab PDF binary & WhatsApp text (`exports.py`)

---

## 3. Module-by-Module Audit (All 13 Modules)

### 3.1 Dashboard (`src/components/dashboard/DashboardOverview.jsx`)
- **Working features:** Summary KPI cards (active fleet count, one-day draft, multi-day draft, session quote count), fleet tariff overview table with mobile stacked cards, recent session quotes with reopen button, backend connectivity & routing/cache status cards, persistence guide.
- **Broken / Incorrect behaviour:** Displays `backendStatus?.version || '3.0.0'` (`DashboardOverview.jsx:239`), showing `3.0.0` even when the backend is offline/unreachable (`AUD-028`). Distance precision shows `.toFixed(1)` (`lines 117, 128`) vs `.toFixed(2)` in `SessionHistoryView.jsx:107`.
- **Missing features:** No quick action to clear session or jump directly to Tariff Settings from the banner.
- **Validation / Edge cases:** Works cleanly with zero vehicles or zero history entries.
- **Recommended improvements:** Display `'— (Offline)'` when backend health check fails; unify distance rounding to 2 decimals.

### 3.2 One-Day Trip Calculator (`src/components/oneday/OneDayCalculator.jsx`, `src/store/useOneDayStore.js`)
- **Working features:** Presets (Madurai–Rameswaram, Chennai Heritage), add/remove/reorder stops, confirm modal on stop deletion, return-to-start toggle, OSRM multi-route with direct fallback, manual leg overrides keyed by `leg_key`, optional stop-order suggestion banner (never auto-applies), step-by-step calculation breakdown, quotation preview, PDF/Print/WhatsApp/Session save.
- **Broken / Incorrect behaviour:** `manualDrafts` local React state is cleared on `loadPreset`, **not** on `removeStop`, `reorderStops`, or `applyOptimizedStops` (`OneDayCalculator.jsx:91-95, 305, 362, 672`) (`AUD-017`). `addStop` (`useOneDayStore.js:186`) coerces `{lat:'', lng:''}` into `(0, 0)` instead of `null` (`AUD-010`).
- **Missing features:** No alternative-route display (`alternatives=true` exists only in backend `/api/routing/leg`). No inline validation error when `passengers` exceeds vehicle seating capacity.
- **Validation / Edge cases:** Properly rejects empty trip titles on PDF export and < 2 stops on history save. Monotonic `oneDayRequestToken` guards against out-of-order async responses.

### 3.3 Multi-Day Tour Package Calculator (`src/components/multiday/MultiDayCalculator.jsx`, `src/store/useMultiDayStore.js`)
- **Working features:** Unlimited days, add/copy/delete/reorder days, per-day stops & return-to-start toggle, overnight halt field, full itinerary toggle, per-day tariff method override, package min-billing days, package toll/permit/parking inputs, day-wise summary table.
- **Broken / Incorrect behaviour:**
  1. **`addDay()` (`useMultiDayStore.js:176-181`) & `syncNextDayStartFromHalt()` (`useMultiDayStore.js:249-254`) assign arbitrary typed `overnight_halt` text the coordinates of `lastStop` — or Chennai (`13.0827, 80.2707`) if `lastStop` lacks coords (`AUD-001`).**
  2. `buildExportPayload()` (`MultiDayCalculator.jsx:88-98`) omits `min_day_adjustment`, `min_day_adjustment_detail`, and `fuel_charge` from `details.summary` (`AUD-003`).
  3. Package charges use `parseFloat(e.target.value) || 0` without clamping negatives (`MultiDayCalculator.jsx:462-466`) (`AUD-009`).
  4. Global `isCalculating` boolean (`useMultiDayStore.js:390`) clears as soon as *any* day finishes even while another day is still routing (`AUD-023`).
- **Missing features:** No UI input for `packageAdditionalCharges.other` or `other_label` (`AUD-008`). Print hides route legs card (`className="card no-print"` at `line 370`), omitting stop-by-stop legs when printing unless Full Itinerary is toggled open. No confirmation before deleting a stop inside a day (unlike One-Day).

### 3.4 Vehicle Management (`src/components/vehicles/VehicleManager.jsx`, `src/store/useVehicleStore.js`)
- **Working features:** 8 starter vehicles (Swift Dzire, Toyota Etios, Maruti Ertiga, Toyota Innova, Innova Crysta, Tempo Traveller 12 & 17, Force Urbania), search filter, add/edit/duplicate/delete/toggle active, tariff comparison modal, confirmation modals on delete & reset.
- **Broken / Incorrect behaviour:** **`normalizeVehicle()` (`useVehicleStore.js:181, 184`) uses `|| 250` for `included_km` and `min_km_per_day`**, silently reverting valid `0` values back to `250` after page reload (`AUD-002`). Empty numeric form inputs coerce via `Number("") === 0` (`VehicleManager.jsx:115`), allowing accidental ₹0 rental saves.
- **Missing features:** Tariff comparison modal omits `legacy_fuel` column, shows empty table if all vehicles are deactivated, and lacks upper-bound guard on `sampleKm` / `sampleDays`. Modal lacks focus trap.

### 3.5 Tariff Settings (`src/components/settings/TariffSettingsView.jsx`, `src/store/useSettingsStore.js`)
- **Working features:** Editable letterhead & default terms, formula reference cards, storage persistence guide table, JSON export, validated JSON import with destructive-overwrite confirmation modal, reset defaults confirmation.
- **Broken / Incorrect behaviour:** No file-size cap before `reader.readAsText(file)` (`TariffSettingsView.jsx:49`) (`AUD-014`). Validation gaps in `validateConfigBackup` (`AUD-013`).
- **Validation / Edge cases:** `<label>` elements lack `htmlFor` attributes across the form (`AUD-025`).

### 3.6 Location Search (`src/components/shared/LocationInput.jsx`, `src/utils/locationSearch.js`, `nominatim_provider.py`)
- **Working features:** Instant local search across 102 verified South India entries (PY & JS catalogs match identically: **102 === 102**), district/state/category display, quick hub chips, keyboard ArrowUp/ArrowDown/Enter/Escape, policy-compliant explicit `Search OSM` button (zero search-as-you-type Nominatim calls), custom destination entry with optional coordinates.
- **Broken / Incorrect behaviour:**
  1. Hardcoded `top: '44px'` on dropdown `<ul role="listbox">` (`LocationInput.jsx:276`) overlaps wrapped `Search OSM` / `Custom` buttons on 320px–425px screens (`AUD-011`).
  2. `nominatim_provider.py:86-95` omits `district` (`addr.get("state_district")` / `county`) from `GeoResult` (`AUD-020`).
  3. `RoutingService.geocode()` (`service.py:165`) slices `combined[: max(limit, 10)]`, ignoring `limit < 10` (`AUD-022`).
- **Accessibility / Edge cases:** Combobox lacks `aria-controls` and `aria-activedescendant`, and `<ul role="listbox">` lacks an `id` (`AUD-025`).

### 3.7 Distance & Route Calculation (`osrm_provider.py`, `service.py`, `cache.py`, `throttle.py`, `src/api/client.js`)
- **Working features:** Strict road distance only (never substitutes straight-line/Haversine distance), `LIVE`/`CACHED`/`MANUAL`/`MIXED`/`PARTIAL`/`UNAVAILABLE` statuses, `TTLCache` bounded LRU+TTL, async per-host throttling (`1.1s`), in-flight request deduplication (`_inflight_legs`), direct client OSRM fallback when backend is unreachable.
- **Broken / Incorrect behaviour:**
  1. `OSRMRoutingProvider` (`osrm_provider.py:58-59`) creates a new `httpx.AsyncClient` per request (no connection pooling) (`AUD-016`).
  2. Retries happen only on HTTP `502/503/504` (`osrm_provider.py:87`), **not** on transient timeout/network connect errors; `get_distance_matrix()` has zero retry and returns `None` without error reason (`AUD-018`).
  3. `AsyncHostThrottler._locks` (`throttle.py:13-17`) binds `asyncio.Lock()` to the first event loop (`AUD-026`).
  4. `TTLCache` (`cache.py`) never sweeps expired entries proactively until lookup or hitting `max_entries=2000` (`AUD-027`).
  5. `calculate_multi_route` loops sequentially (good for public OSRM 1 req/s, slow on 10+ uncached stops).

### 3.8 Stop Reordering & Route Optimization (`service.py:34-91`, `OneDayCalculator.jsx:112-133`)
- **Working features:** Manual up/down reordering in both One-Day and Multi-Day; optional `Suggest Order` using OSRM `/table/v1/driving/` matrix; preserves entered order unless user clicks `Apply Order`.
- **Broken / Incorrect behaviour:** `solve_stop_order()` (`service.py:76-91`) applies 2-opt refinement **only** for `include_return=True`; one-way trips (`include_return=False`) use greedy Nearest-Neighbor only and can return suboptimal stop sequences (`AUD-019`). Matrix requests fail silently above 15 stops (`osrm_provider.py:117`). Not exposed in Multi-Day day editor.

### 3.9 Session History (`src/components/history/SessionHistoryView.jsx`, `src/store/useSessionHistoryStore.js`)
- **Working features:** Saves One-Day and Multi-Day snapshots in `sessionStorage`, reopen into active calculator, per-entry delete & full clear-session confirmation modals, quick PDF/WhatsApp actions, clear persistence explanation banner.
- **Broken / Incorrect behaviour:** `handleCopy` (`SessionHistoryView.jsx:57`) silently swallows clipboard errors with empty `catch { // ignore }` (`AUD-029`). PDF/Copy/Open WhatsApp icon buttons lack `aria-label` (`lines 127-136`).

### 3.10 Quotation Preview (`src/components/shared/QuotationPreviewModal.jsx`)
- **Working features:** Branded white printable-style preview sheet, Escape-to-close, Print/Copy WhatsApp/Open WhatsApp/Download PDF actions, One-Day leg table and `explanation_lines`.
- **Broken / Incorrect behaviour:** Multi-day preview (`QuotationPreviewModal.jsx:110-128`) **omits** `min_day_adjustment`, `fuel_charge`, `extra_km_charge`, `driver_bata_total`, `package_additional_charges`, and `method_label`, and displays `.toFixed(1)` km while One-Day preview displays `.toFixed(2)` (`AUD-003`).

### 3.11 PDF Export (`backend/app/services/exports.py`, `src/utils/exports.js`)
- **Working features:** Server-side ReportLab PDF with `repeatRows=1` pagination, `splitLongWords=1`, `_esc()` XML escaping, `sanitize_filename()`, Indian Lakh/Crore formatting (`Rs.`), plus client-side `jsPDF` fallback.
- **Broken / Incorrect behaviour:**
  1. Backend multi-day PDF `sum_rows` (`exports.py:302-321`) **omits `min_day_adjustment` and `fuel_charge`**, so listed components do not sum to Grand Total on short multi-day tours (`min_billing_days > days_count`) or legacy fuel mode (`AUD-003`).
  2. Client fallback multi-day PDF (`src/utils/exports.js:209-219`) omits the **entire** `summary` breakdown table and drops customer `email`, `pickup_time`, `passengers`, and `pickup_address` (`AUD-003`, `AUD-015`).
  3. Built-in Helvetica font in ReportLab / `jsPDF` cannot render `₹` (replaced only in `exp_lines` / `_fmt_rs`, **not** if typed inside `title`, `notes`, or `terms`) or Tamil Unicode script (`AUD-024`).
  4. `exports.py:282` formats day KM with `:.1f` while `summary` uses `:.2f`.

### 3.12 WhatsApp Sharing (`backend/app/services/exports.py:364-453`, `src/utils/exports.js:9-105`)
- **Working features:** Backend formatter + offline JS fallback formatter; `window.open(..., '_blank', 'noopener,noreferrer')`; copy-to-clipboard with fallback message.
- **Broken / Incorrect behaviour:**
  1. One-day WhatsApp (`exports.py:406-416`, `exports.js:44`) rounds leg KM, included KM, and extra KM to **1 decimal** while the formula right below uses **2 decimals** (`85.0 km` vs `84.96 extra km`, `AUD-004`).
  2. Multi-day WhatsApp (`exports.py:427-436`, `exports.js:61-70`) **completely omits** `min_day_adjustment`, `fuel_charge`, `package_additional_charges`, and tariff summary breakdown (`AUD-003`).
  3. Backend and frontend fallback produce different One-Day formats (bulleted summary + `_Formula:_` vs `explanation_lines`) (`AUD-021`).
  4. `openWhatsAppShare()` (`src/utils/exports.js:101-104`) strips non-digits without prepending India country code `91` for 10-digit Indian numbers (`9876543210` → `wa.me/9876543210`) (`AUD-030`).

### 3.13 JSON Backup and Restore (`src/components/settings/TariffSettingsView.jsx`, `src/utils/validators.js`)
- **Working features:** Exports versioned JSON (`vehicles` + `company` + timestamp), parses JSON safely, runs `validateConfigBackup`, always asks confirmation before replacing saved config.
- **Broken / Incorrect behaviour:** `validateConfigBackup()` (`validators.js:58-87`) skips validation of `min_km_per_day`, `fuel_cost_per_km`, `min_billing_days`, `seating_capacity`, `one_day_tariff_method`, `multi_day_tariff_method`, `is_active`, `company` field types/lengths, and array size limit (`AUD-013`). No file-size cap before `reader.readAsText(file)` (`AUD-014`).

---

## 4. Tariff Calculation Verification

Both engines were verified independently:
1. Automated test suites (`parity_cases.json` in `pytest` and `node --test`).
2. **13 adversarial fuzz cases** beyond `parity_cases.json` (`1.005`, `250.004`, `250.005`, `99999.99`, `-15.5`, `1e-7`, `included_km="0"`, `0.3*19.99+0.1`, `100000*10000`, legacy M2 zero km, `99999.99*99999.99`, `included_km=-50`, `min_km_per_day=0`): **0 mismatches**.
3. **6 step-by-step worked examples** executed in Python and Node.js:

| Case | Inputs (Method, KM, Vehicle Rules) | Expected Math Step-by-Step | Backend PY (`paise`) | Frontend JS (`paise`) | Match |
| --- | --- | --- | :---: | :---: | :---: |
| **1. Day-Rent (decimal)** | Innova Crysta, `384.96 km`, 1d, rent `4500`, incl `300`, extra `22`, bata `600` | Extra: `384.96 − 300 = 84.96 km`; Base `4500.00` + Extra `84.96×22 = 1869.12` + Bata `600.00` = **`₹6,969.12`** | `696912` | `696912` | **PASSED** |
| **2. Day-Rent (integer)** | Innova Crysta, `385 km`, 1d, rent `4500`, incl `300`, extra `22`, bata `600` | Extra: `85 km`; `4500 + 1870 + 600` = **`₹6,970.00`** | `697000` | `697000` | **PASSED** |
| **3. Per-KM (below min)** | Swift Dzire, `180 km`, 1d, min `250/day`, rate `13`, bata `400` | Billable: `max(180,250)=250`; `250×13 = 3250` + `400` = **`₹3,650.00`** | `365000` | `365000` | **PASSED** |
| **4A. Legacy M1** | `200 km ≤ 250`, rent `2200`, fuel `11`, bata `400` | `2200 + (200×11 = 2200) + 400` = **`₹4,800.00`** | `480000` | `480000` | **PASSED** |
| **4B. Legacy M2** | `280 km > 250`, km_rate `13`, bata `400` | `(280×13 = 3640) + 400` (no rent/fuel) = **`₹4,040.00`** | `404000` | `404000` | **PASSED** |
| **5. Multi-Day short** | 1 actual day, `min_billing_days=2`, `200 km`, Ertiga rent `3000`, incl `250`, bata `500`, pkg toll `500`+permit `250` | Day 1: `3500` + Min-day adj: `3000+500 = 3500` + Pkg add: `750` = **`₹7,750.00`** | `775000` | `775000` | **PASSED** |
| **6. Indian Grouping** | `1234567.89` | Lakh/Crore grouping: `Rs. 12,34,567.89` | `Rs. 12,34,567.89` | `Rs. 12,34,567.89` | **PASSED** |

### Cross-Output Consistency Matrix (Same Trip)

| Scenario | Frontend UI | Backend API | Backend PDF | Client Fallback PDF | Backend WhatsApp | Client WhatsApp | Preview Modal |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **One-Day `₹6,969.12` total** | `₹6,969.12` | `₹6,969.12` | `Rs. 6,969.12` | `Rs. 6,969.12` | `₹6,969.12` | `₹6,969.12` | `₹6,969.12` |
| **One-Day `84.96` extra KM text** | `84.96` | `84.96` | `84.96 km` | `84.96` | **`85.0 km` vs `84.96`** | `84.96` (legs `172.5`) | `84.96` |
| **Multi-Day `₹7,750.00` total** | `₹7,750.00` | `₹7,750.00` | `Rs. 7,750.00` | `Rs. 7,750.00` | `₹7,750.00` | `₹7,750.00` | `₹7,750.00` |
| **Multi-Day `₹3,500` min-day adj** | Shown | Shown | **OMITTED** | **OMITTED** | **OMITTED** | **OMITTED** | **OMITTED** |
| **Multi-Day `₹750` pkg charges** | Shown | Shown | Shown | **OMITTED** | **OMITTED** | **OMITTED** | **OMITTED** |

**Exact Verified WhatsApp Proof (Case 1 — rounding contradiction):**
```text
*Route Breakdown:*
  1. Madurai -> Rameswaram (172.5 km, ~180 min)
  2. Rameswaram -> Madurai (212.5 km, ~210 min)
- Extra KM: 85.0 km
- Extra KM Charge: ₹1,869.12
_Formula: (1 day(s) × ₹4,500.00 = ₹4,500.00 Base) + (84.96 extra km × ₹22.00 = ₹1,869.12) + (1 day(s) × ₹600.00 = ₹600.00 Bata) = ₹6,969.12_
```
*(Notice `172.5 + 212.5 = 385.0` vs Total `384.96 km`, and `85.0 km` vs `84.96 extra km`.)*

**Exact Verified WhatsApp Proof (Case 5 — unexplained ₹4,250.00 gap):**
```text
*Day-Wise Itinerary:*
*Day 1:* Day 1
   200.0 km | ₹3,500.00
------------------------
*GRAND TOTAL: ₹7,750.00*
```

### Edge-Case Findings in Pricing Engines
- `included_km = 0` computes properly inside both engines (`inclZero.extra_distance_km === 100` for 100 km) — the `0 → 250` bug is solely in `useVehicleStore.js:181,184`.
- `parseToScaledBigInt('1e25')` returns **`0`** (because `Number('1e25').toFixed(8)` stays `'1e+25'` and fails `DECIMAL_RE`).
- `parseToScaledBigInt('1,200')` returns **`0`** (comma fails `DECIMAL_RE`).
- `calculateMultiDayTour` uses `calculated_days[0]` for `min_day_adjustment` (`tariff_engine.py:372-375`, `pricingEngine.js:440-445`) — if Day 1 is `legacy_fuel` or differs in rate from Day 2, it silently charges Day 1's `day_rent`, and does **not** increment `included_distance_km` for the added minimum days.
- `validate_tariff_inputs` exists in both `tariff_engine.py` and `pricingEngine.js` but is **never called** by any router or UI component (dead helper).

---

## 5. Distance and Location Verification

- **Catalog Coverage & Parity:** **PASSED** — `PY=102, JS=102`, exact catalog match across Tamil Nadu, Kerala, Karnataka, Andhra Pradesh, Telangana, and Puducherry (cities, pilgrimage destinations, airports, railway stations, bus terminals).
- **Road Distance vs Straight-Line:** **PASSED** — Zero Haversine/straight-line fallback exists in backend or frontend. Failed legs return `distance_km: 0.0` with `success: False` and `source: "UNAVAILABLE"`.
- **Nominatim Policy Compliance:** **PASSED** — Typing filters local catalog only; Nominatim `/search` runs only when the user explicitly clicks `Search OSM` or presses Enter with no highlighted dropdown item. `AsyncHostThrottler` enforces `≥1.1s` interval.
- **Coordinate Validation Gaps:**
  - `hasValidCoordinates({ lat: '', lng: '' })` returned **`true`** (live Node.js check, `src/utils/validators.js:5-12`).
  - `addStop()` (`useOneDayStore.js:186`) and `addStopToDay()` (`useMultiDayStore.js:294`) have the same `'' != null` check → coerces blank strings to `(0, 0)`.
  - `addDay()` (`useMultiDayStore.js:176-181`) and `syncNextDayStartFromHalt()` (`useMultiDayStore.js:249-254`) reuse `lastStop`'s coordinates (or Chennai `13.0827, 80.2707`) for arbitrarily typed `overnight_halt` text.
- **Routing Resilience & Optimization:**
  - In-flight dedup (`_inflight_legs`) and bounded `TTLCache` verified in source.
  - `OSRMRoutingProvider` only retries `502/503/504`, not timeouts/network drops; `get_distance_matrix` has zero retries.
  - `alternatives=true` works on backend `POST /api/routing/leg`, zero UI integration.
  - `solve_stop_order` skips 2-opt when `include_return=False`.

---

## 6. UI and Responsive Audit

> [!WARNING]
> **VISUAL TESTING STATUS: `NOT TESTED`**  
> Earlier Chrome browser automation failed with `Could not find DevToolsActivePort ... (ENOENT)` because Chrome remote debugging was not enabled. Therefore, **no live screenshot, overflow measurement, contrast check, or touch-hit-area verification was performed** at **320px, 375px, 425px, 768px, 1024px, 1366px, or 1920px**. Findings below come strictly from **static CSS/JSX code inspection**.

| Viewport | Status | Static Code Inspection Assessment |
| --- | :---: | --- |
| **320px mobile** | **`NOT TESTED`** | `LocationInput.jsx:276` hardcoded `top: '44px'` will overlap wrapped `Search OSM`+`Custom` buttons (~86px row). `MobileNav` packs 6 buttons (~53px wide each — tight for labels). `grid-form-2` collapses to 1 column (`640px`). |
| **375px mobile** | **`NOT TESTED`** | Same `LocationInput` `top: '44px'` overlap risk when placeholder + 2 buttons wrap. |
| **425px mobile** | **`NOT TESTED`** | Marginal wrap risk on `LocationInput` depending on font width. |
| **768px tablet** | **`NOT TESTED`** | Sidebar hides (`max-width: 768px`), bottom nav shows, `grid-2col-calc` stacks (`max-width: 1024px`), Header hides backend status pill (`hide-on-mobile`). |
| **1024px laptop** | **`NOT TESTED`** | `grid-2col-calc` switches to single column while `248px` sidebar remains visible (~776px content width — clean). |
| **1366px desktop** | **`NOT TESTED`** | Full sidebar + `1.15fr / 0.85fr` calculator grid (`max-width: 1280px`). |
| **1920px large desktop** | **`NOT TESTED`** | Centered `1280px` container avoids ultra-wide stretching. |

**Static Accessibility & UX Gaps:** Missing `htmlFor`/`id` bindings on most form inputs (`VehicleManager`, `TariffSettingsView`, `CustomerInfoCard`, `TariffPanel`, `MultiDayCalculator`); missing `aria-controls`/`aria-activedescendant` on `LocationInput` combobox; missing `aria-label` on `SessionHistoryView` export icon buttons; no focus trap in modals; empty `catch` on clipboard copy in `SessionHistoryView`.

---

## 7. Security Audit

Live FastAPI `TestClient` probes and static checks executed (zero secrets printed):

| Check | Result | Evidence |
| --- | :---: | --- |
| **Security Headers** | **PASSED** | `x-content-type-options: nosniff`, `x-frame-options: DENY`, `referrer-policy: strict-origin-when-cross-origin` verified live (`200`). |
| **CORS Policy** | **PASSED** | `http://localhost:5173` allowed (`200`), `https://evil.example.com` rejected (`400 None`). Wildcard `*` raises `RuntimeError` in production (`config.py:29-30`). |
| **Rate Limiting** | **HIGH (`AUD-005`)** | 125 req loop returned `{200: 118, 429: 7}` (120/min enforced), **but sending `X-Forwarded-For: 1.2.3.4` immediately bypassed `429` → `200`**. Unbounded `_hits` dict leaks memory (`main.py:27`). |
| **Payload Size / Schema** | **MEDIUM (`AUD-006`)** | 500-char `title` rejected (`422`), **but 500 KB arbitrary JSON in `ExportQuotationRequest.details` returned `200`** (`schemas.py:252`). `stops: list[dict]` untyped (`schemas.py:102`). No global body size limit. |
| **Auth / Authorization** | **LOW (Intentional)** | Public stateless calculator has no auth; acceptable for no-DB requirement, but creates abuse exposure for Render Free CPU and public OSRM/Nominatim quotas. |
| **Secret Exposure** | **PASSED** | Zero secrets or private API keys found in `src/`; `ORS_API_KEY` stays backend-only (unused currently). |
| **XSS & PDF Injection** | **PASSED** | React auto-escapes JSX; ReportLab escapes all user text via `xml.sax.saxutils.escape` (`_esc`); `sanitize_filename()` prevents header injection. |
| **WhatsApp URL Safety** | **PASSED** (with `LOW` bug) | Uses `encodeURIComponent(text)` and `noopener,noreferrer`. Missing `91` prefix for 10-digit Indian phone numbers. |
| **JSON Import Safety** | **MEDIUM (`AUD-013/014`)** | Uses `JSON.parse` + confirmation modal (no `eval`), but missing file-size limit and incomplete schema validation. |
| **Frontend Dep Audit** | **PASSED** | `npm audit --omit=dev` → `found 0 vulnerabilities`. |
| **Backend Dep Audit** | **`NOT TESTED`** | `pip-audit` is not installed in `backend/venv` (not installed per audit-only rule). |
| **CSP / HSTS** | **LOW** | No `Content-Security-Policy` or `Strict-Transport-Security` header configured. |

---

## 8. Performance Audit

| Metric | Measured Value | Assessment |
| --- | --- | --- |
| **Vite Production Build** | `912 ms` (`2340` modules) | Fast |
| **JS/CSS Bundle Sizes (`dist/assets/`)** | `index.css`: `10.19 kB` (`2.79 kB` gz); `index.js`: `247.80 kB` (`65.64 kB` gz); `vendor.js`: `209.72 kB` (`65.59 kB` gz); `ui.js`: `25.52 kB` (`9.18 kB` gz); `pdf.js`: `399.65 kB` (`129.77 kB` gz); `html2canvas.js`: `198.53 kB` (`46.28 kB` gz); `index.es.js`: `151.03 kB` (`48.66 kB` gz); `purify.es.js`: `32.05 kB` (`12.81 kB` gz); `rolldown-runtime.js`: `0.77 kB` (`0.44 kB` gz) | **Static top-level `import { jsPDF } from 'jspdf'` (`src/utils/exports.js:1`)** pulls ~`630 kB` raw (~`189 kB` gz) PDF/canvas/purify chunks eagerly instead of lazy dynamic `import('jspdf')` (`AUD-012`). |
| **API Response Times (local TestClient)** | `/api/health`: `27.80 ms`; `/api/exports/pdf`: `23.49 ms` (`3450 bytes`) | Very fast locally (excluding Render cold start / external OSRM latency). |
| **Backend Concurrency & Pooling** | Per-request `httpx.AsyncClient`; sequential multi-stop & multi-day loops | Acceptable for 1 req/s OSRM policy; wasteful TLS handshakes on cache misses (`AUD-016`). |
| **Local `backend/venv` Hygiene** | Contains leftover `Django==5.1.15`, `djangorestframework==3.17.2`, `django-cors-headers==4.9.0`, `gunicorn==26.2.0`, `PyMySQL==1.2.3`, `requests==2.34.2`, `whitenoise==6.12.0`, `cryptography==50.0.2` | Not in `backend/requirements.txt`, so clean Render deploys are unaffected, only local venv bloat. |

---

## 9. Test Execution Results

Every command below was actually executed in this audit session:

| Suite | Exact Command | Actual Result | Notes / Errors |
| --- | --- | --- | --- |
| **Backend pytest** | `pytest -v` (in `backend/`) | **19 passed, 2 warnings in 0.98s** | Warnings: `opentelemetry._logs` deprecation (`fastapi/telemetry/_api.py:10`); `starlette.testclient` `httpx` deprecation. |
| **Frontend tests** | `npm test` | **13 passed, 0 failed in 274.26ms** | Runs `pricingEngine.test.js`, `locationSearch.test.js`, `validators.test.js`, `itinerary.test.js`. |
| **Frontend lint** | `npm run lint` | **0 warnings, 0 errors in 52ms** | **Runs `oxlint` (104 rules, 39 files), NOT ESLint.** ESLint is not installed. |
| **Frontend build** | `npm run build` | **Succeeded in 912ms** | Vite `8.4.6`, 2340 modules. |
| **NPM audit** | `npm audit --omit=dev` | **0 vulnerabilities** | Clean production dependency tree. |
| **PY ↔ JS fuzz parity** | Custom Python+Node script (13 edge cases) | **0 mismatches** | Included `1.005`, `250.004`, `250.005`, `99999.99`, `-15.5`, `1e-7`, `included_km="0"`, `included_km=-50`, `min_km_per_day=0`, legacy M2 zero km. |
| **Catalog parity** | Custom Python+Node script | **PY=102, JS=102, MATCH=True** | Exact catalog match. |
| **Live API security/export probe** | Python `TestClient` script | **Executed** | Confirmed `429` + `XFF_SPOOF_BYPASS: 200`, `MAX_LEN_500_TITLE: 422`, `UNBOUNDED_DETAILS_500KB: 200`, WhatsApp `85.0 km` vs `84.96` and multi-day omission proofs. |
| **Visual browser QA** | Earlier `browser` subagent | **`NOT TESTED`** | Failed: Chrome `DevToolsActivePort` missing (`ENOENT`). |
| **Python CVE audit** | `pip-audit` | **`NOT TESTED`** | `pip-audit` not installed. |

### Missing Test Coverage
- React component / DOM interaction tests (React Testing Library + Vitest).
- End-to-end Playwright/Cypress workflows & visual viewport regression tests (320px–1920px).
- `OSRMRoutingProvider` & `NominatimGeocodingProvider` mocked HTTP tests (timeouts, `429`, `502` retry, malformed JSON, empty response).
- `InMemoryRateLimiter` & `TTLCache` expiry/eviction/memory-bound tests.
- `src/utils/exports.js` unit tests (`buildLocalWhatsAppText`, `openWhatsAppShare`, fallback PDF generation).
- Zustand store integration tests (`useVehicleStore` reload persistence with `0` values, `useMultiDayStore.syncNextDayStartFromHalt` & `addDay` coordinates, `useOneDayStore` race token).
- Automated CI check asserting Python ↔ JS destination catalog parity.

---

## 10. Deployment Readiness (Cloudflare Pages Free + Render Free)

| Item | Status | Details |
| --- | :---: | --- |
| **Stateless API / No DB** | **PASSED** | Zero database required; `health` returns `"database": "none (stateless)"`. |
| **Render Blueprint (`render.yaml`)** | **MEDIUM** | Correctly sets `rootDir: backend`, `plan: free`, `healthCheckPath: /api/health`, `PYTHON_VERSION: 3.12.7`. However, `CORS_ALLOWED_ORIGINS` defaults to `http://localhost:5173` (must be updated manually before deploy) and `NOMINATIM_USER_AGENT` still reads `2.0`. |
| **Cloudflare Pages Free configs** | **MEDIUM (`AUD-007`)** | `vercel.json` exists, **but `public/_redirects` and `public/_headers` do NOT exist** — Cloudflare Pages won't apply SPA fallback or security headers (`nosniff`, `DENY`, `Referrer-Policy`) from `vercel.json`. |
| **Environment Variable (`VITE_API_BASE_URL`)** | **PASSED** | Configurable in `src/api/client.js:4` and documented in `.env.example`. |
| **Cold Start Handling** | **PASSED** | 6s health timeout marks status `sleeping` ("Waking Up (~30–60s)"), calculators continue working locally with direct OSRM fallback. |
| **Refresh & Persistence** | **PASSED** | `localStorage` retains fleet/letterhead/theme; `sessionStorage` retains active drafts & history across refreshes and clears on tab close. |
| **Free-Tier Limitations** | **Documented** | Render Free sleeps after 15 min idle (~30–60s cold start), resets in-memory route/geo cache and rate-limit state on restart/sleep, shares egress IPs with public OSRM/Nominatim limits. |
| **Git / CI Readiness** | **MEDIUM** | Large uncommitted V2/V3 working tree vs initial commit `8c9a572`; no `.github/workflows` CI running `pytest` + `npm test` + `npm run build`. |

---

## 11. Critical Bugs (`CRITICAL` & `HIGH`)

No `CRITICAL` bugs were identified. Below are all **5 `HIGH`** bugs with complete reproduction details:

### `AUD-001` — Multi-Day `addDay()` and `syncNextDayStartFromHalt()` assign wrong coordinates (or Chennai)
- **Severity:** **HIGH**
- **File Path & Lines:** `src/store/useMultiDayStore.js:176-181`, `src/store/useMultiDayStore.js:249-254`
- **Description:** When `overnight_halt` contains typed text that does not match `lastStop`, both functions create the next day's starting stop using `haltName` paired with `lastStop.lat`/`lastStop.lng` — or silently fall back to Chennai (`13.0827, 80.2707`) if `lastStop` lacks coordinates.
- **Reproduction Steps:** On Day 1 (ending at `Madurai`), type `Munnar` into `Overnight Halt`, click `Sync → Day 2` (or click `Add Day`). Inspect Day 2 stop 1.
- **Expected Behaviour:** Either require picking a verified location with coordinates for overnight halt, or leave `lat: null, lng: null` so the user enters verified coordinates or manual KM.
- **Actual Behaviour:** Stop 1 is named `Munnar` but carries **Madurai's coordinates** (or Chennai's if `lastStop` has no coords), silently calculating false road distances.
- **Recommended Fix:** Replace the free-text halt input with `LocationInput` storing `{name, lat, lng}`; if free text differs from `lastStop.name`, set `lat: null, lng: null` (never default to Chennai).

### `AUD-002` — `included_km = 0` and `min_km_per_day = 0` silently revert to `250` on reload
- **Severity:** **HIGH**
- **File Path & Lines:** `src/store/useVehicleStore.js:181`, `src/store/useVehicleStore.js:184`
- **Description:** `normalizeVehicle()` uses logical OR (`|| 250`) instead of nullish coalescing (`?? 250`). Because `0` is falsy in JavaScript, legitimate `0` km thresholds are overwritten with `250` when reloaded from `localStorage`.
- **Reproduction Steps:** In Vehicle Manager, edit any vehicle, set `Included KM / Day = 0` and `Min KM / Day = 0`, save, then refresh the page.
- **Expected Behaviour:** Both fields remain `0` after page refresh (matching `tariff_engine.py` and `pricingEngine.js`, both of which handle `0` accurately).
- **Actual Behaviour:** Both silently revert to `250`, undercharging extra KM / minimum billing on reload.
- **Recommended Fix:** Parse with a helper checking `Number.isFinite(n) && n >= 0` rather than `|| 250` (and keep `min_km_per_day` falling back only when `undefined`/`null`/`NaN`).

### `AUD-003` — Multi-Day PDF, Client PDF, WhatsApp & Preview omit `min_day_adjustment`, `fuel_charge`, and/or `package_additional_charges`
- **Severity:** **HIGH**
- **File Path & Lines:** `src/components/multiday/MultiDayCalculator.jsx:88-98`, `backend/app/services/exports.py:302-321`, `backend/app/services/exports.py:427-436`, `src/utils/exports.js:61-70`, `src/utils/exports.js:209-219`, `src/components/shared/QuotationPreviewModal.jsx:110-128`
- **Description:** `MultiDayCalculator.buildExportPayload()` omits `min_day_adjustment`, `min_day_adjustment_detail`, and `fuel_charge` from `details.summary`. Backend PDF omits `min_day_adjustment` and `fuel_charge`. Both WhatsApp formatters, the client fallback PDF, and `QuotationPreviewModal` omit **all** package-level summary lines and jump straight from day subtotals to Grand Total.
- **Reproduction Steps:** Configure a 1-day tour with `Min Billing Days = 2`, Maruti Ertiga (`₹3,000` rent, `₹500` bata), and `Toll = ₹500`, `Permit = ₹250`. Export WhatsApp / PDF / open Preview.
- **Expected Behaviour:** Every quotation output itemizes Day 1 (`₹3,500.00`), Min-Day Adjustment (`₹3,500.00`), Package Additional Charges (`₹750.00`), and Grand Total (`₹7,750.00`).
- **Actual Behaviour:** Live WhatsApp output printed `Day 1: 200.0 km | ₹3,500.00` followed immediately by `GRAND TOTAL: ₹7,750.00` — an unexplained **`₹4,250.00` gap**.
- **Recommended Fix:** Include `min_day_adjustment`, `min_day_adjustment_detail`, and `fuel_charge` in `MultiDayCalculator.buildExportPayload()`, and render the complete summary table consistently across ReportLab PDF, `jsPDF` fallback, both WhatsApp formatters, and `QuotationPreviewModal`.

### `AUD-004` — WhatsApp & PDF round distances to 1 decimal next to 2-decimal tariff formulas
- **Severity:** **HIGH**
- **File Path & Lines:** `backend/app/services/exports.py:282`, `backend/app/services/exports.py:406-416`, `backend/app/services/exports.py:435`, `src/utils/exports.js:44`, `src/utils/exports.js:67`, `src/utils/exports.js:204`
- **Description:** Leg distances, included KM, extra KM, and day KM are formatted with `:.1f` / `.toFixed(1)` while total distance and formula lines use 2 decimals.
- **Reproduction Steps:** Calculate a 1-day Innova Crysta trip totaling `384.96 km` (legs `172.46` + `212.50`), generate WhatsApp text.
- **Expected Behaviour:** Consistent 2-decimal distance display matching `84.96 × ₹22.00 = ₹1,869.12`.
- **Actual Behaviour:** WhatsApp prints `172.5 + 212.5` (= `385.0`) and `- Extra KM: 85.0 km` directly above `(84.96 extra km × ₹22.00 = ₹1,869.12)`.
- **Recommended Fix:** Standardize distance formatting to 2 decimals (`:.2f` / `.toFixed(2)` or trimmed helper `_format_km`) across PDF, WhatsApp, Preview, and Dashboard.

### `AUD-005` — Rate limiter trivially bypassed via spoofed `X-Forwarded-For` header
- **Severity:** **HIGH**
- **File Path & Lines:** `backend/app/main.py:71-73`
- **Description:** Middleware blindly trusts the client-supplied first IP in `X-Forwarded-For` without verifying trusted proxy hops.
- **Reproduction Steps:** Send 120+ requests to `/api/vehicles/defaults` until receiving HTTP `429`. Repeat immediately with header `X-Forwarded-For: 1.2.3.4`.
- **Expected Behaviour:** Spoofed headers do not reset per-client rate limits.
- **Actual Behaviour:** Verified live — request returned HTTP **`200`** immediately after `429`.
- **Recommended Fix:** Only trust `X-Forwarded-For` behind an explicit `TRUST_PROXY_HEADERS` / trusted-proxy CIDR setting (taking the rightmost untrusted hop or Render's verified `CF-Connecting-IP` / `X-Render-Client-IP` where documented), and add key eviction (see `AUD-006`).

---

## 12. Major Improvements Required (`MEDIUM`)

| ID | File Path & Lines | Description | Repro / Expected vs Actual | Recommended Fix |
| --- | --- | --- | --- | --- |
| **`AUD-006`** | `backend/app/schemas.py:102, 252`, `backend/app/main.py:27` | Unbounded `details: dict` (`500 KB` returned `200`), untyped `stops: list[dict]`, no HTTP body size cap, and `_hits` IP dict never evicts expired keys. | Send `500 KB` JSON in `details` → `200`; rotate IPs → unbounded RAM growth on Render 512 MB. | Replace `details` with typed Pydantic model + size limit; add ASGI body-size middleware (e.g., 128 KB max); sweep stale IP keys periodically or cap `_hits` with LRU. |
| **`AUD-007`** | `public/` (missing `_redirects`, `_headers`), `render.yaml:24` | Missing Cloudflare Pages SPA fallback & security header files (`vercel.json` is ignored by Cloudflare Pages). `render.yaml` defaults CORS to `localhost:5173`. | Deploy `dist/` to Cloudflare Pages → deep links/headers rely only on defaults. | Add `public/_redirects` (`/* /index.html 200`) and `public/_headers` with `nosniff`, `DENY`, `Referrer-Policy`, cache rules; document updating Render CORS before launch. |
| **`AUD-008`** | `src/components/multiday/MultiDayCalculator.jsx:461-466` | Missing `Other` / `other_label` inputs for package-level additional charges. | Engine & One-Day support `other`; Multi-Day UI hides it. | Add `Other (₹)` and `Other Label` fields next to Toll/Permit/Parking. |
| **`AUD-009`** | `src/components/multiday/MultiDayCalculator.jsx:462-466` | Package charge inputs use `parseFloat(e.target.value) \|\| 0` without clamping negatives. | Typing `-500` in Toll stores `-500` in UI input while pricing engine clamps to `0`. | Reuse `parseNonNeg()` from `TariffPanel` (move to `validators.js`). |
| **`AUD-010`** | `src/utils/validators.js:5-12`, `src/store/useOneDayStore.js:186`, `src/store/useMultiDayStore.js:294` | `hasValidCoordinates({ lat: '', lng: '' })` returned **`true`**, and `addStop`/`addStopToDay` treat `''` as `0` (Null Island). | Pass `{lat:'', lng:''}` → silently routed from `(0, 0)`. | Reject empty/whitespace strings before `Number(...)` conversion. |
| **`AUD-011`** | `src/components/shared/LocationInput.jsx:276` | Hardcoded `top: '44px'` on dropdown `<ul role="listbox">`. | At 320px–425px, wrapped buttons make input group ~86px tall, so dropdown overlaps buttons. | Anchor dropdown inside a `position: relative` wrapper around the input or use `top: 'calc(100% + 4px)'`. |
| **`AUD-012`** | `src/utils/exports.js:1` | Static top-level `import { jsPDF } from 'jspdf'` bundles `pdf` (`399.65 kB`) + `html2canvas` (`198.53 kB`) + `purify.es` (`32.05 kB`) eagerly. | Initial load pays for PDF engine even when user never downloads PDF. | Use dynamic `const { jsPDF } = await import('jspdf')` inside the fallback `catch` block. |
| **`AUD-013`** | `src/utils/validators.js:58-87` | `validateConfigBackup` skips `min_km_per_day`, `fuel_cost_per_km`, `min_billing_days`, `seating_capacity`, tariff method enums, `is_active`, `company` schema, and array length cap. | Import malformed backup → invalid fields silently pass until normalized. | Validate every vehicle & company field strictly and cap vehicle count (e.g., `<= 200`). |
| **`AUD-014`** | `src/components/settings/TariffSettingsView.jsx:49` | No file-size guard before `reader.readAsText(file)`. | Selecting a huge `.json` file can freeze the browser tab. | Reject files larger than e.g. `1 MB` before calling `readAsText`. |
| **`AUD-015`** | `src/utils/exports.js:182` | Client fallback PDF omits customer `email`, `pickup_time`, `passengers`, and `pickup_address`. | Offline PDF contains less customer info than backend PDF. | Match all customer fields rendered in `backend/app/services/exports.py`. |
| **`AUD-016`** | `backend/app/services/routing/osrm_provider.py:58-59, 136` | Creates a brand-new `httpx.AsyncClient` on every upstream request. | Repeated TLS handshakes add latency to uncached multi-stop queries. | Reuse a shared lifespan-managed `httpx.AsyncClient`. |
| **`AUD-017`** | `src/components/oneday/OneDayCalculator.jsx:305, 362, 672` | `manualDrafts` not cleared on `removeStop`, `reorderStops`, or `applyOptimizedStops` (only on `loadPreset`). | Stale draft values can persist if identical leg keys reappear. | Clear or prune `manualDrafts` when stop list changes. |
| **`AUD-018`** | `backend/app/services/routing/osrm_provider.py:87-105, 115-157` | Retries skip transient timeout/connect errors; `get_distance_matrix()` has zero retry and swallows failure reason. | Momentary network blip fails a leg immediately instead of retrying once. | Add 1 bounded retry on `ConnectError`/`ReadTimeout` and return structured matrix error status. |
| **`AUD-019`** | `backend/app/services/routing/service.py:76-91` | `solve_stop_order()` skips 2-opt refinement for one-way (`include_return=False`) trips. | Suboptimal intermediate sightseeing order on 4+ stop one-way trips. | Apply 2-opt fixing indices `0` and `n-1` for one-way routes as well. |

---

## 13. Minor Improvements (`LOW`)

| ID | File Path & Lines | Issue & Recommended Fix |
| --- | --- | --- |
| **`AUD-020`** | `backend/app/services/routing/nominatim_provider.py:86-95` | Drops `addr.get("state_district")` / `addr.get("county")` → `GeoResult.district` is always empty. Populate it for disambiguation. |
| **`AUD-021`** | `backend/app/services/exports.py:424` vs `src/utils/exports.js:48` | Backend & frontend WhatsApp One-Day formatters output different structures. Unify the template. |
| **`AUD-022`** | `backend/app/services/routing/service.py:165` | `combined[: max(limit, 10)]` ignores requested `limit < 10`. Use `combined[:limit]`. |
| **`AUD-023`** | `src/store/useMultiDayStore.js:390` | Single global `isCalculating` boolean across all days. Track `calculatingDayIds` per day. |
| **`AUD-024`** | `backend/app/services/exports.py:66-85` | Built-in Helvetica lacks `₹` glyph and Tamil Unicode script (boxes appear if typed in `title`/`notes`/`terms`). Embed Noto Sans / DejaVu subset font. |
| **`AUD-025`** | `LocationInput.jsx:171`, `VehicleManager.jsx`, `TariffSettingsView.jsx`, `CustomerInfoCard.jsx` | Missing `aria-controls`/`aria-activedescendant` on combobox, missing `htmlFor`/`id` on form labels, missing modal focus traps, missing `aria-label` on `SessionHistoryView.jsx:127-136`. |
| **`AUD-026`** | `backend/app/services/routing/throttle.py:13-17` | `asyncio.Lock()` cached per key across event loops; safe in single-loop uvicorn, unsafe in multi-loop test runners. Recreate if running loop changes. |
| **`AUD-027`** | `backend/app/services/routing/cache.py` | Expired entries remain in memory until accessed or `max_entries` reached. Periodically prune expired entries on `set()`. |
| **`AUD-028`** | `src/components/dashboard/DashboardOverview.jsx:239` | Shows `backendStatus?.version \|\| '3.0.0'` even when offline. Show `'—'` when unreachable. |
| **`AUD-029`** | `src/components/history/SessionHistoryView.jsx:57` | Empty `catch` on clipboard write gives no feedback. Show user-visible fallback notice. |
| **`AUD-030`** | `src/utils/exports.js:101-104` | `openWhatsAppShare` does not prepend `91` for 10-digit Indian phone numbers (`9876543210` → `wa.me/9876543210`). Prepend `91` when `digits.length === 10`. |
| **`AUD-031`** | `src/store/pricingEngine.js:24-34`, `backend/app/config.py:41`, `render.yaml:36`, local `backend/venv` | `parseToScaledBigInt` silently zeroes `'1e25'`/`'1,200'`; `NOMINATIM_USER_AGENT` still reads `2.0`; unused `validate_tariff_inputs` helpers; leftover Django packages in local `backend/venv`; `oxlint` used instead of ESLint; `MultiDayCalculator` hides `min_day_adjustment` from `included_distance_km`. |

---

## 14. Missing Features

- Alternative route selector UI (backend `POST /api/routing/leg` supports `alternatives=true`, frontend never exposes it).
- Stop-order optimization button inside Multi-Day day editor (currently One-Day only).
- `Other Charges` + label inputs in Multi-Day package summary (`AUD-008`).
- Customer form validation (`return_date < pickup_date`, `passengers > vehicle.seating_capacity`, phone/email format warnings).
- Automated CI workflow (`.github/workflows`) running `pytest`, `npm test`, `npm run lint`, `npm run build`, and catalog parity verification.
- Optional `Content-Security-Policy` / HSTS headers and Tamil/Unicode PDF font embedding.
- Live automated visual/responsive regression suite (Playwright across 320px–1920px).

---

## 15. Files That May Need Future Modification

*(Read-only list — zero files modified during this audit.)*

- `src/store/useMultiDayStore.js` (`AUD-001`, `AUD-010`, `AUD-023`)
- `src/store/useVehicleStore.js` (`AUD-002`)
- `src/components/multiday/MultiDayCalculator.jsx` (`AUD-003`, `AUD-008`, `AUD-009`)
- `backend/app/services/exports.py` (`AUD-003`, `AUD-004`, `AUD-021`, `AUD-024`)
- `src/utils/exports.js` (`AUD-003`, `AUD-004`, `AUD-012`, `AUD-015`, `AUD-021`, `AUD-030`)
- `src/components/shared/QuotationPreviewModal.jsx` (`AUD-003`)
- `backend/app/main.py` & `backend/app/schemas.py` (`AUD-005`, `AUD-006`)
- `src/utils/validators.js` & `src/store/useOneDayStore.js` (`AUD-010`, `AUD-013`)
- `src/components/shared/LocationInput.jsx` (`AUD-011`, `AUD-025`)
- `src/components/settings/TariffSettingsView.jsx` (`AUD-014`, `AUD-025`)
- `backend/app/services/routing/osrm_provider.py`, `service.py`, `nominatim_provider.py`, `throttle.py`, `cache.py` (`AUD-016`, `AUD-018`, `AUD-019`, `AUD-020`, `AUD-022`, `AUD-026`, `AUD-027`)
- `public/_redirects`, `public/_headers`, `render.yaml`, `backend/app/config.py` (`AUD-007`, `AUD-031`)
- `src/components/oneday/OneDayCalculator.jsx`, `src/components/dashboard/DashboardOverview.jsx`, `src/components/history/SessionHistoryView.jsx`, `src/components/vehicles/VehicleManager.jsx` (`AUD-017`, `AUD-025`, `AUD-028`, `AUD-029`)
- `src/store/pricingEngine.js` & `backend/app/core/tariff_engine.py` (`AUD-031`, dead `validate_tariff_inputs` integration)

---

## 16. Final Readiness Assessment & Scorecard

### Scorecard (Out of 100)

| Category | Score | Weight | Weighted Points | Key Reason |
| --- | :---: | :---: | :---: | --- |
| **Functionality** | **82** | 15% | 12.30 | All 13 modules implemented; deductions for `AUD-001`, `AUD-002`, `AUD-008`, `AUD-017`, missing `alternatives` UI |
| **Tariff accuracy** | **84** | 15% | 12.60 | Bit-for-bit PY ↔ JS exact paise parity; deductions for `AUD-002`, `AUD-003`, `AUD-004`, `AUD-009`, `AUD-031` |
| **Distance accuracy** | **76** | 12% | 9.12 | Strict road distances + caching/throttling; deductions for `AUD-001`, `AUD-010`, `AUD-018`, `AUD-019`, `AUD-020` |
| **UI/UX** | **78** | 8% | 6.24 | Clean commercial design system; visual check `NOT TESTED`; `AUD-011`, `AUD-025`, `AUD-028`, `AUD-029` |
| **Mobile responsiveness** | **65** | 8% | 5.20 | Breakpoints & stacked cards look solid in CSS, but **live 320–1920px testing `NOT TESTED`** + `AUD-011` overlap bug |
| **Security** | **74** | 12% | 8.88 | Zero `npm audit` CVEs, XML escaping, prod CORS guard; deductions for `AUD-005`, `AUD-006`, `AUD-013`, `AUD-014`, no `pip-audit` |
| **Performance** | **79** | 7% | 5.53 | Fast build (`912ms`) & local API (`23–28ms`); deductions for eager `jsPDF` (`AUD-012`), per-request `AsyncClient` (`AUD-016`) |
| **Code quality** | **83** | 8% | 6.64 | Modular provider pattern, zero `oxlint` issues; minor drift (`2.0`), unused validators, leftover local Django venv pkgs |
| **Testing coverage** | **62** | 8% | 4.96 | Strong tariff parity, but zero React DOM tests, zero E2E/visual tests, zero HTTP mock tests for OSRM/Nominatim |
| **Deployment readiness** | **78** | 7% | 5.46 | Clean stateless Render blueprint & offline fallback; missing Cloudflare `public/_redirects`/`_headers`, uncommitted tree |
| **WEIGHTED OVERALL** | **76.9 / 100** | **100%** | **76.93** | *(Unweighted simple mean across 10 categories: `761 / 10 = 76.1 / 100`)* |

### Calculation Formula
$$\text{Weighted Score} = (82\times0.15) + (84\times0.15) + (76\times0.12) + (78\times0.08) + (65\times0.08) + (74\times0.12) + (79\times0.07) + (83\times0.08) + (62\times0.08) + (78\times0.07) = 76.93 \approx \mathbf{76.9 / 100}$$

### Verdict
- **Internal / Controlled Staging Use:** **YES** — accurate core calculation engine, working PDF/WhatsApp flows for standard trips, zero critical vulnerabilities.
- **Public Production Launch (Cloudflare Pages + Render Free):** **Fix `AUD-001` through `AUD-007` first**, execute live browser QA across 320px–1920px, commit the clean V3.0 tree, and run `pip-audit` in a clean virtual environment before launch.
