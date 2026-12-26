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

The UI exposes **exactly two calculation methods** for both One-Day trips and Multi-Day tour packages. Older saved configs normalize via `normalizeToTwoMethods()`:
- `km_wise`, `per_km`, `per_km_flat` → **`km_wise`**
- `day_rent_fuel`, `day_rent`, `fixed_daily`, `hybrid`, `custom`, `legacy_fuel` → **`day_rent_fuel`**

### Method A: KM-Wise (`km_wise`)
- **Editable inputs:** Total Distance (KM), Rate per KM (`km_rate`), Number of Days (`trip_days`, min `1`), Driver Batta Mode (`daily` | `total`), Additional Charges (`additional`), Toll (`toll`), Parking (`parking`), Permit (`permit`, optional/legacy), Other Expenses (`other`, `other_label`), Night Charge (`night_charge`), Discount (`discount`).
- **Formula:**
  ```text
  KM Charges (base_rental)   = Total Distance × Rate per KM
  Fuel Charges (fuel_charge) = 0.00
  Driver Batta               = (Chargeable Days × Driver Batta/Day)  if mode == "daily"
                               manual_driver_bata_total               if mode == "total"
  Expenses Total             = toll + parking + permit + additional + other
  Gross Total                = KM Charges + Driver Batta + Expenses Total + night_charge
  Final Total                = max(0.00, Gross Total − min(discount, Gross Total))
  ```
- **No minimum KM floor** is applied in `km_wise`.

### Method B: Day-Rent (`day_rent_fuel`)
- **Editable inputs:** Number of Days (`trip_days`, min `1`), Daily Vehicle Rent (`day_rent`), Fuel Charge per KM (`fuel_cost_per_km`), Total Distance (KM), Driver Batta Mode (`daily` | `total`), Additional Charges, Toll, Parking, Permit (optional/legacy), Other Expenses (+ `other_label`), Night Charge, Discount.
- **Formula:**
  ```text
  Vehicle Rent (base_rental) = Chargeable Days × Daily Vehicle Rent
  Fuel Charges (fuel_charge) = Total Distance × Fuel Charge per KM
  Driver Batta               = (Chargeable Days × Driver Batta/Day)  if mode == "daily"
                               manual_driver_bata_total               if mode == "total"
  Expenses Total             = toll + parking + permit + additional + other
  Gross Total                = Vehicle Rent + Fuel Charges + Driver Batta + Expenses Total + night_charge
  Final Total                = max(0.00, Gross Total − min(discount, Gross Total))
  ```
- **No `included_km` switch** occurs in `day_rent_fuel`; fuel is charged linearly across the total distance.

---

## 3. Mutually Exclusive Driver Batta Rule

- `driver_bata_mode = "daily"` → charges `chargeable_days × driver_bata` and **ignores** `manual_driver_bata_total`.
- `driver_bata_mode = "total"` → charges `manual_driver_bata_total` **once** and **ignores** `driver_bata` per day.
- Both values are **never** added together.
- On Multi-Day minimum billing day adjustments (`extra_min_days > 0`), if Day 1 uses `driver_bata_mode = "total"`, extra minimum days add `0.00` batta so a one-off manual batta is never duplicated.

---

## 4. Multi-Day Mixed Calculation & Expense Aggregation

Each day in `calculate_multiday_tour()` / `calculateMultiDayTour()` is evaluated independently (`trip_days = 1`, `min_billing_days = 1`) with its own:
- `tariff_method` (`km_wise` or `day_rent_fuel`)
- `day_rent`, `km_rate`, `fuel_cost_per_km`
- `driver_bata_mode`, `driver_bata`, `manual_driver_bata_total`
- `additional_charges` (individual day expenses: `toll`, `parking`, `permit`, `additional`, `other`, `other_label`)
- `night_charge`, `discount`

The **`Apply This Method & Rates to All Days`** button copies the active day's method, rates, batta mode/value, night charge, and discount to every day while preserving each day's stops, routes, distances, local sightseeing KM, overrides, overnight halt, and individual day expenses.

### Zero-Double-Counting Invariant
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
- Display & export summaries use the combined non-overlapping component totals:
  - `toll_total` = `sum(day.toll) + package.toll`
  - `parking_total` = `sum(day.parking) + package.parking`
  - `permit_total` = `sum(day.permit) + package.permit`
  - `additional_fee_total` = `sum(day.additional) + package.additional`
  - `other_total` = `sum(day.other) + package.other`
  - `day_additional_charges_total` = `sum(day.additional_charges_total)`
  - `combined_additional_charges_total` = `day_additional_charges_total + additional_charges_total`
- When day-level and package-level expenses use different `other_label` values, PDF/WhatsApp summaries display `Other Expenses` instead of showing only one label.

---

## 5. Worked Verification Examples (From `parity_cases.json` & Unit Tests)

### Example 1 — One-Day KM-Wise
- Inputs: `350 km`, `km_rate = ₹18`, `1 day`, daily batta `₹500`, `toll = ₹250`, `parking = ₹100`, `additional = ₹150`, `other = ₹50`
- Calculation: `6,300.00 (KM) + 500.00 (Batta) + 550.00 (Expenses)` = **`₹7,350.00`** (`735000` paise)

### Example 2 — Day-Rent with Manual Total Batta (Mutual Exclusivity)
- Inputs: `280.5 km`, `2 days`, `day_rent = ₹3,000`, `fuel_cost_per_km = ₹12.50`, `driver_bata = ₹999` (ignored), `driver_bata_mode = "total"`, `manual_driver_bata_total = ₹800`, `toll = ₹300`, `parking = ₹120`, `additional = ₹200`, `other = ₹80`
- Calculation: `6,000.00 (Rent) + 3,506.25 (Fuel) + 800.00 (Manual Total Batta) + 700.00 (Expenses)` = **`₹11,006.25`** (`1100625` paise)

### Example 3 — Four-Day Mixed Tour (`KM-Wise / Day-Rent / KM-Wise / Day-Rent`)
- Day 1 (`km_wise`): `200 × ₹18 + ₹400 daily + ₹150 toll` = `₹4,150.00`
- Day 2 (`day_rent_fuel`): `₹3,000 rent + (250 × ₹12 fuel) + ₹550 manual total batta (₹999 ignored) + ₹100 parking` = `₹6,650.00`
- Day 3 (`km_wise`): `180 × ₹19.50 + ₹600 daily + ₹200 additional` = `₹4,310.00`
- Day 4 (`day_rent_fuel`): `₹3,200 rent + (220.5 × ₹12.50 fuel) + ₹450 daily + ₹75.50 other` = `₹6,481.75`
- Package-level expenses: `toll ₹300 + parking ₹150 + additional ₹250 + other ₹100` = `₹800.00`
- Combined totals: `base_rental ₹13,310.00 + fuel ₹5,756.25 + batta ₹2,000.00 + toll ₹450.00 + parking ₹250.00 + additional ₹450.00 + other ₹175.50` = **`₹22,391.75`** (`2239175` paise)

---

## 6. Legacy Backward-Compatible Methods (API Only)
Retained inside `SUPPORTED_METHODS` for existing API clients and regression tests (not exposed in the simplified two-method UI):
- `day_rent` — Included KM + Extra KM rate
- `per_km` — Minimum KM per day × Per-KM rate
- `per_km_flat` — Actual KM × Per-KM rate
- `fixed_daily` — Chargeable days × Daily rent
- `hybrid` — Day rent + included/extra KM + batta + charges
- `custom` — Declarative base fee + rent + KM + extra KM (no `eval`)
- `legacy_fuel` — RTT Method 1 (rent + fuel) / Method 2 (entire KM × rate)
