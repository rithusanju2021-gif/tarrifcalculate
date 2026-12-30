# Tariff Calculation Engine Reference — RTTTarrif

Both the Python backend (`backend/app/core/tariff_engine/engine.py`) and the JavaScript frontend (`frontend/src/store/pricingEngine.js`) implement the **exact same arithmetic** using Python `Decimal` (`ROUND_HALF_UP`) and JavaScript `BigInt` integer paise. Every calculation returns both rupee values and integer `*_paise` fields, verified against shared `backend/tests/parity_cases.json`.

---

## 1. Distance Inputs & Total Coverage KM

Before pricing runs, the authoritative distance is resolved as:

- **Automatic / manual leg sum:** `route_distance_km = sum(resolved leg distances)`
- **Local sightseeing KM:** `local_sightseeing_km >= 0` (manually entered per trip or per day)
- **Normal coverage:** `total_distance_km = total_coverage_km = route_distance_km + local_sightseeing_km`
- **Independent Total Distance Override:** When `manualTotalKmOverride` (One-Day) or `manualTotalKmOverride` (per-day Multi-Day) is set, the frontend passes that authoritative value as `actual_km` and `local_sightseeing_km = 0` so sightseeing KM is **never double-added**.

---

## 2. Primary User-Facing Calculation Methods

The UI exposes **exactly two calculation methods** across **Local Sightseeing**, **One-Day Trip**, and **Multi-Day Tour** — with **ZERO preloaded rates** (operators enter every rate manually). Older saved configs normalize via `normalizeToTwoMethods()`:
- `km_wise`, `per_km`, `per_km_flat` → **`km_wise`** (*Kilometre Basis / KM-Based*)
- `day_rent_fuel`, `day_rent`, `fixed_daily`, `hybrid`, `custom`, `legacy_fuel` → **`day_rent_fuel`** (*Day Rent Basis / Day-Rent*)

### Method A: Kilometre Basis (`km_wise`)
- **Editable inputs:** Total Distance (KM), Rate per KM (`km_rate`), Driver Batta per Day (`driver_bata`), Driver Batta Days (`bata_days`, `0 = none`), Driver Batta Mode (`daily` | `total`), Manual Total Driver Batta (`manual_driver_bata_total`), Additional Charges (`additional`), Toll (`toll`), Parking (`parking`), Other Expenses (`other`, `other_label`), dynamic user-defined `custom_expenses[]` (`[{ id, label, amount }]`), Permit (`permit`, optional/legacy), Night Charge (`night_charge`), Discount (`discount`).
- **Formula:**
  ```text
  Distance Charge (base_rental) = Total Distance × Rate per KM
  Driver Batta                  = (bata_days × Driver Batta/Day)  if mode == "daily"
                                  manual_driver_bata_total        if mode == "total"
  Expenses Total                = toll + parking + permit + additional + other + sum(custom_expenses)
  Gross Total                   = Distance Charge + Driver Batta + Expenses Total + night_charge
  Final Total                   = max(0.00, Gross Total − min(discount, Gross Total))
  ```
- **No minimum KM floor** is applied in `km_wise`.

### Method B: Day Rent Basis (`day_rent_fuel`)
- **Editable inputs:** Number of Days (`trip_days`, min `1`), Daily Rent (`day_rent`), Fuel Rate per KM (`fuel_cost_per_km`), Total Distance (KM), Driver Batta per Day, Driver Batta Days (`bata_days`, `0 = none`), Driver Batta Mode (`daily` | `total`), standard + dynamic `custom_expenses[]`, Night Charge, Discount.
- **Formula:**
  ```text
  Day Rent (base_rental)     = Days × Daily Rent
  Fuel Charges (fuel_charge) = Total Distance × Fuel Rate per KM
  Driver Batta               = (bata_days × Driver Batta/Day)  if mode == "daily"
                               manual_driver_bata_total        if mode == "total"
  Expenses Total             = toll + parking + permit + additional + other + sum(custom_expenses)
  Gross Total                = Day Rent + Fuel Charges + Driver Batta + Expenses Total + night_charge
  Final Total                = max(0.00, Gross Total − min(discount, Gross Total))
  ```
- **No `included_km` or preloaded rates** are injected in the UI; fuel is calculated linearly on Total KM. *(API-only legacy `day_rent` with `included_km` / `included_km_scope` remains inside `SUPPORTED_METHODS` for backward compatibility.)*

---

## 3. Mutually Exclusive Driver Batta Rule

- `driver_bata_mode = "daily"` → charges `bata_days × driver_bata` (supports **`bata_days = 0`**; defaults to `chargeable_days` when omitted) and **ignores** `manual_driver_bata_total`.
- `driver_bata_mode = "total"` → charges `manual_driver_bata_total` **once** and **ignores** `driver_bata` and `bata_days`.
- Both values are **never** added together.
- On Multi-Day minimum billing day adjustments (`extra_min_days > 0`), `extra_min_days` compares `min_billing_days` against **`total_segment_days`** (sum of each segment's `trip_days`) so multi-day segments are never double-charged. If Day 1 uses `driver_bata_mode = "total"`, extra minimum days add `0.00` batta.

---

## 4. Multi-Day Mixed Calculation & Expense Aggregation

Each segment/day in `calculate_multiday_tour()` / `calculateMultiDayTour()` is evaluated independently with its own:
- `trip_days` (rental days per entry, `>= 1`) and `bata_days` (`>= 0`)
- `tariff_method` (`km_wise` or `day_rent`)
- `day_rent`, `included_km`, `included_km_scope` (`"per_day"` | `"per_trip"`), `extra_km_rate`, `km_rate`
- `driver_bata_mode`, `driver_bata`, `manual_driver_bata_total`
- optional per-day `vehicle_name` override (`vehicleNameOverride` in UI)
- `additional_charges` (individual day expenses including `custom_expenses[]`)
- `night_charge`, `discount`

When **`days = []`** (empty clean slate), `chargeable_days` and `total_segment_days` return `0` and `final_amount_paise` reflects only package-level charges (or `0`).

The **`Apply This Method & Rates to All Days`** button copies the active day's method, rates, `included_km_scope`, batta mode/value/`bata_days`, night charge, and discount to every day while preserving each day's stops, routes, distances, local sightseeing KM, overrides, overnight halt, and individual day expenses.

### Zero-Double-Counting Invariants
- `rent_charge_total_paise + distance_charge_total_paise == base_rental_paise` (including `min_day_adjustment` base additions).
- `additional_charges_total` / `additional_charges_total_paise` = **package-level expenses only**, preserving:
  ```text
  final_amount_paise == max(0,
      sum(day.final_amount_paise)
      + min_day_adjustment_paise
      + additional_charges_total_paise   # package-level only
      + package_night_charge_paise
      - package_discount_paise
  )
  ```
- Combined non-overlapping component totals returned alongside `additional_charges_total`:
  - `toll_total`, `parking_total`, `permit_total`, `additional_fee_total`, `other_total`, `custom_expenses_total`
  - `day_additional_charges_total`, `combined_additional_charges_total`

---

## 5. Worked Verification Examples (From `parity_cases.json` & Unit Tests)

### Example 1 — One-Day KM-Based (`bata_days = 0`, Custom Expenses)
- Inputs: `150 km`, `km_rate = ₹16`, `bata = ₹500`, `bata_days = 0`, `custom_expenses = [{ Guide: ₹500 }, { Boat: ₹250.50 }]`
- Calculation: `2,400.00 (Distance) + 0.00 (Batta) + 750.50 (Custom Expenses)` = **`₹3,150.50`** (`315050` paise)

### Example 2 — Day-Rent with `included_km_scope = "per_trip"`
- Inputs: `620 km`, `trip_days = 2`, `day_rent = ₹3,000`, `included_km = 500` (`"per_trip"`), `extra_km_rate = ₹18`, `bata = ₹500`, `bata_days = 2`, `custom_expenses = [{ Forest Pass: ₹350 }]`
- Calculation: `6,000.00 (Base Rent) + 2,160.00 (120 extra km × ₹18) + 1,000.00 (Batta) + 350.00 (Forest Pass)` = **`₹9,510.00`** (`951000` paise)
- Switching scope to `"per_day"` with `500 km/day` makes Included KM `1,000 km`, Extra KM `0`, reducing the total to **`₹7,350.00`**.

### Example 3 — Mixed Segments with Per-Trip Included KM & Custom Expenses
- Segment 1 (`day_rent`, `trip_days = 2`, `per_trip`): `620 km`, rent `₹3,000 × 2`, incl `500 km`, extra `120 × ₹18`, bata `₹500 × 2`, toll `₹200`, custom `Entry ₹150` = `₹9,510.00`
- Segment 2 (`km_wise`, `trip_days = 1`): `180 km × ₹15`, `bata_days = 0`, parking `₹80` = `₹2,780.00`
- `min_billing_days = 3` (`total_segment_days = 3`, so `extra_min_days = 0`)
- Package custom expense: `Driver Room ₹600.00`
- Grand Total: `9,510.00 + 2,780.00 + 600.00` = **`₹12,890.00`** (`1289000` paise)

---

## 6. Legacy Backward-Compatible Methods (API Only)
Retained inside `SUPPORTED_METHODS` for existing API clients and regression tests (not exposed in the simplified two-method UI):
- `day_rent_fuel` — Chargeable days × Daily rent + Total KM × Fuel rate/KM
- `per_km` — Minimum KM per day × Per-KM rate
- `per_km_flat` — Actual KM × Per-KM rate
- `fixed_daily` — Chargeable days × Daily rent

---

## 7. Unified Single-Page Quotation Engine (`computeUnifiedQuotation`)

Added in `frontend/src/store/pricingEngine.js` as the single shared calculation source for **Dashboard KPIs**, **UnifiedCalculator** (`local`, `one_day`, `multi_day`), **Customer Preview**, **Print Sheet**, **WhatsApp**, and **Customer PDF** payloads:

- **Quotation ID:** `generateQuotationNumber()` → `RTT-YYYYMMDD-XXXX`.
- **No Silent Zeroing:** Unconfigured fields are stored as `null` (never `0`). When required rates, batta, toll, or parking allowances are `null`, explicit entries are emitted in `warnings[]`. Setting `0` explicitly marks the rule configured as `₹0` with zero warnings.
- **Automatic Resolution Precedence:**
  1. Rental rates: `adminAdjustments` → `vehicle.tariff` (mode-specific `local_*` first for `local`) → `tariffRules[mode]`.
  2. Driver Batta: `adminAdjustments.driver_bata` (`ADMIN_OVERRIDE`) → `vehicle.tariff.driver_bata × chargeableDays` (`VEHICLE_AUTO`) → `tariffRules[mode].driver_bata_per_day × chargeableDays` (`CENTRAL_AUTO`) → `UNCONFIGURED` warning.
  3. Toll Estimate (NO live toll API): `adminAdjustments.toll` (`ADMIN_OVERRIDE`, `toll_is_estimate = false`) → `tariffRules[mode].toll_value` scaled by `per_trip` | `per_day` | `per_km` (`ESTIMATE_AUTO`, `toll_is_estimate = true`) → `UNCONFIGURED` warning.
  4. Parking Estimate (NO live parking API): `adminAdjustments.parking` (`ADMIN_OVERRIDE`, `parking_is_estimate = false`) → `tariffRules[mode].parking_value` scaled by `per_trip` | `per_day` | `per_stop` (`ESTIMATE_AUTO`, `parking_is_estimate = true`) → `UNCONFIGURED` warning.
- **Admin Adjustments Replace (Never Double-Charge):** Setting an override in the collapsible panel replaces that component's automatic rule for the active quotation only.
- **Exact Paise Arithmetic:** All rental subtotals delegate to `calculateTripTariff()` (`BigInt` integer paise). `total_rental = base_rental + extra_km_charge + fuel_charge`; `final_amount = max(0, total_rental + driver_bata + toll + parking + other - discount)`.
- `hybrid` — Day rent + included/extra KM + batta + charges
- `custom` — Declarative base fee + rent + KM + extra KM (no `eval`)
- `legacy_fuel` — RTT Method 1 (rent + fuel) / Method 2 (entire KM × rate)
