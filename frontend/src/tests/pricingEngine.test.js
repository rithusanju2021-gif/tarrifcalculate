import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  calculateTripTariff,
  calculateMultiDayTour,
  formatIndianCurrency,
  validateTariffInputs,
} from '../store/pricingEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const parityPath = path.resolve(__dirname, '../../../backend/tests/parity_cases.json');
const parity = JSON.parse(fs.readFileSync(parityPath, 'utf-8'));

test('Single-day parity matches Python backend Decimal engine down to the exact paisa', () => {
  for (const tc of parity.single_day_cases) {
    const res = calculateTripTariff(tc.input);
    for (const [field, expectedPaise] of Object.entries(tc.expected_paise)) {
      assert.equal(
        res[`${field}_paise`],
        expectedPaise,
        `Mismatch in [${tc.name}] field ${field}_paise`
      );
    }
    assert.ok(Array.isArray(res.explanation_lines) && res.explanation_lines.length >= 3);
  }
});

test('Multi-day parity matches Python backend Decimal engine down to the exact paisa', () => {
  for (const tc of parity.multi_day_cases) {
    const res = calculateMultiDayTour(tc.days, tc.min_billing_days, tc.package_additional_charges);
    assert.equal(res.final_amount_paise, tc.expected_final_paise, tc.name);
    const sumDays = res.days.reduce((acc, d) => acc + d.final_amount_paise, 0);
    assert.equal(
      sumDays + res.min_day_adjustment_paise + res.additional_charges_total_paise,
      res.final_amount_paise,
      `Sum invariant failed in ${tc.name}`
    );
  }
});

test('Indian Lakh/Crore currency formatting works identically', () => {
  assert.equal(formatIndianCurrency(0), '₹0.00');
  assert.equal(formatIndianCurrency(6970), '₹6,970.00');
  assert.equal(formatIndianCurrency(123450.5), '₹1,23,450.50');
  assert.equal(formatIndianCurrency(12345678.9), '₹1,23,45,678.90');
});

test('parseToScaledBigInt handles commas, zero included_km, and scientific notation', () => {
  const comma = calculateTripTariff({ actual_km: '1,200', trip_days: 1, tariff_method: 'per_km', km_rate: 10, min_km_per_day: 0 });
  assert.equal(comma.total_distance_km, 1200);
  assert.equal(comma.base_rental_paise, 1200000);

  const inclZero = calculateTripTariff({ actual_km: 100, trip_days: 1, tariff_method: 'day_rent', day_rent: 1000, included_km: 0, extra_km_rate: 10 });
  assert.equal(inclZero.extra_distance_km, 100);
  assert.equal(inclZero.final_amount_paise, 200000);

  const tiny = calculateTripTariff({ actual_km: '1e-7', trip_days: 1, tariff_method: 'per_km', km_rate: 10, min_km_per_day: 0 });
  assert.equal(tiny.total_distance_km, 0);
});

test('validateTariffInputs rejects negative, NaN, Infinite, and invalid days', () => {
  const errs = validateTariffInputs({
    actual_km: -10,
    day_rent: NaN,
    included_km: Infinity,
    min_billing_days: 0,
    vehicle_name: '',
  });
  assert.equal(errs.length, 5);
});
