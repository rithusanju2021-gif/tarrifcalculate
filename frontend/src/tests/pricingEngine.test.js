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
    assert.equal(
      res.rent_charge_total_paise + res.distance_charge_total_paise,
      res.base_rental_paise,
      `Rent+Distance split failed in ${tc.name}`
    );
    if (tc.days.length === 0) {
      assert.equal(res.chargeable_days, 0);
      assert.equal(res.total_segment_days, 0);
    }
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

test('Combined Methods A-H, prompt Innova 350km example, night/discount & PY parity match', async () => {
  const { compareTariffMethods } = await import('../store/pricingEngine.js');
  const ex = calculateTripTariff({
    actual_km: 350, trip_days: 1, tariff_method: 'day_rent',
    day_rent: 1600, included_km: 250, extra_km_rate: 16, driver_bata: 200, vehicle_name: 'Innova',
  });
  assert.equal(ex.extra_distance_km, 100);
  assert.equal(ex.final_amount_paise, 340000);

  assert.equal(calculateTripTariff({ actual_km: 120, tariff_method: 'per_km_flat', km_rate: 15, min_km_per_day: 250, driver_bata: 400 }).final_amount_paise, 220000);
  assert.equal(calculateTripTariff({ actual_km: 900, trip_days: 2, tariff_method: 'fixed_daily', day_rent: 2500, driver_bata: 500 }).final_amount_paise, 600000);
  assert.equal(calculateTripTariff({
    actual_km: 350, tariff_method: 'hybrid', day_rent: 1600, included_km: 250,
    extra_km_rate: 16, driver_bata: 200, night_charge: 300, discount: 200, additional_charges: { toll: 100 },
  }).final_amount_paise, 360000);
  assert.equal(calculateTripTariff({
    actual_km: 100, tariff_method: 'custom', custom_base_fee: 500, day_rent: 1000,
    km_rate: 10, included_km: 250, extra_km_rate: 20, driver_bata: 200, discount: 100,
  }).final_amount_paise, 260000);
  assert.equal(calculateTripTariff({ actual_km: 100, tariff_method: 'per_km_flat', trip_type: 'one_way', km_rate: 15, one_way_km_rate: 18, round_trip_km_rate: 14 }).final_amount_paise, 180000);
  assert.equal(calculateTripTariff({ actual_km: 100, tariff_method: 'per_km_flat', trip_type: 'round_trip', km_rate: 15, one_way_km_rate: 18, round_trip_km_rate: 14 }).final_amount_paise, 140000);
  assert.equal(calculateTripTariff({ actual_km: 10, tariff_method: 'per_km_flat', km_rate: 10, discount: 99999 }).final_amount_paise, 0);
  assert.equal(compareTariffMethods({ actual_km: 350, day_rent: 1600, included_km: 250, extra_km_rate: 16, km_rate: 16, driver_bata: 200 }).length, 9);

  // Tests 3, 4, 5 & 6 — two-method JS parity with Python
  const allDr = calculateMultiDayTour(
    [200, 250, 180, 220].map((km, i) => ({
      day_number: i + 1,
      actual_km: km,
      tariff_method: 'day_rent_fuel',
      day_rent: 3000,
      fuel_cost_per_km: 12,
      driver_bata: 500,
    })),
    1,
    { toll: 400 }
  );
  assert.equal(allDr.final_amount_paise, 2460000);
  assert.equal(allDr.fuel_charge_paise, 1020000);
  assert.equal(allDr.toll_total_paise, 40000);

  const allKw = calculateMultiDayTour(
    [200, 250, 180, 220].map((km, i) => ({
      day_number: i + 1,
      actual_km: km,
      tariff_method: 'km_wise',
      km_rate: 18,
      driver_bata: 500,
    })),
    1,
    { parking: 250 }
  );
  assert.equal(allKw.final_amount_paise, 1755000);
  assert.equal(allKw.fuel_charge_paise, 0);
  assert.equal(allKw.parking_total_paise, 25000);

  const mixed = calculateMultiDayTour(
    [
      { day_number: 1, actual_km: 200, tariff_method: 'km_wise', km_rate: 18, driver_bata: 400, driver_bata_mode: 'daily', additional_charges: { toll: 150 } },
      { day_number: 2, actual_km: 250, tariff_method: 'day_rent_fuel', day_rent: 3000, fuel_cost_per_km: 12, driver_bata: 999, driver_bata_mode: 'total', manual_driver_bata_total: 550, additional_charges: { parking: 100 } },
      { day_number: 3, actual_km: 180, tariff_method: 'km_wise', km_rate: 19.5, driver_bata: 600, driver_bata_mode: 'daily', additional_charges: { additional: 200 } },
      { day_number: 4, actual_km: 220.5, tariff_method: 'day_rent_fuel', day_rent: 3200, fuel_cost_per_km: 12.5, driver_bata: 450, driver_bata_mode: 'daily', additional_charges: { other: 75.5 } },
    ],
    1,
    { toll: 300, parking: 150, additional: 250, other: 100 }
  );
  assert.equal(mixed.base_rental_paise, 1331000);
  assert.equal(mixed.fuel_charge_paise, 575625);
  assert.equal(mixed.driver_bata_total_paise, 200000);
  assert.equal(mixed.toll_total_paise, 45000);
  assert.equal(mixed.parking_total_paise, 25000);
  assert.equal(mixed.additional_fee_total_paise, 45000);
  assert.equal(mixed.other_total_paise, 17550);
  assert.equal(mixed.final_amount_paise, 2239175);

  const md = calculateMultiDayTour(
    [{ day_number: 1, actual_km: 200, tariff_method: 'day_rent', day_rent: 2000, included_km: 250, driver_bata: 300 }],
    1, null, 400, 200, 275
  );
  assert.equal(md.calculated_distance_km, 200);
  assert.equal(md.total_distance_km, 275);
  assert.equal(md.is_total_distance_overridden, true);
  assert.equal(md.final_amount_paise, 250000);
});

test('Local Sightseeing KM adds cleanly to One-Day and Multi-Day Total Coverage KM without double counting', () => {
  const oneDay = calculateTripTariff({
    actual_km: 220.5,
    local_sightseeing_km: 45.25,
    trip_days: 1,
    tariff_method: 'day_rent',
    day_rent: 2000,
    included_km: 250,
    extra_km_rate: 16,
    driver_bata: 300,
  });
  assert.equal(oneDay.route_distance_km, 220.5);
  assert.equal(oneDay.local_sightseeing_km, 45.25);
  assert.equal(oneDay.total_coverage_km, 265.75);
  assert.equal(oneDay.extra_distance_km, 15.75);
  // 2000 + (15.75 * 16 = 252) + 300 = 2552.00
  assert.equal(oneDay.final_amount_paise, 255200);

  const zeroLocal = calculateTripTariff({
    actual_km: 220.5,
    local_sightseeing_km: 0,
    trip_days: 1,
    tariff_method: 'per_km_flat',
    km_rate: 10,
    driver_bata: 200,
  });
  assert.equal(zeroLocal.total_coverage_km, 220.5);
  assert.equal(zeroLocal.final_amount_paise, 240500);

  const md = calculateMultiDayTour(
    [
      { day_number: 1, actual_km: 180, local_sightseeing_km: 30, tariff_method: 'per_km_flat', km_rate: 10, driver_bata: 200 },
      { day_number: 2, actual_km: 150.5, local_sightseeing_km: 49.5, tariff_method: 'per_km_flat', km_rate: 10, driver_bata: 200 },
    ],
    1
  );
  assert.equal(md.route_distance_km, 330.5);
  assert.equal(md.local_sightseeing_km, 79.5);
  assert.equal(md.total_coverage_km, 410);
  // (210*10+200) + (200*10+200) = 2300 + 2200 = 4500
  assert.equal(md.final_amount_paise, 450000);
});

test('computeUnifiedQuotation handles Local, One-Day, Multi-Day, estimates, overrides & null warnings', async () => {
  const { computeUnifiedQuotation, generateQuotationNumber } = await import('../store/pricingEngine.js');

  const qNum = generateQuotationNumber(new Date('2026-12-30T10:00:00Z'));
  assert.match(qNum, /^RTT-20261230-\d{4}$/);

  // 1. Missing config (null) MUST emit clear warnings — never silently treat missing as ₹0
  const unconf = computeUnifiedQuotation({
    tripMode: 'local',
    totalKm: 120,
    tripDays: 1,
    vehicleName: 'Swift Dzire',
    vehicleTariff: null,
    tariffRule: { method: 'day_rent', included_km: null, driver_bata_per_day: null, toll_value: null, parking_value: null },
  });
  assert.ok(unconf.warnings.length >= 4);
  assert.equal(unconf.driver_bata_source, 'UNCONFIGURED');
  assert.equal(unconf.toll_source, 'UNCONFIGURED');
  assert.equal(unconf.parking_source, 'UNCONFIGURED');

  // 2. Explicit 0 means configured as ₹0 — ZERO warnings!
  const explicitZero = computeUnifiedQuotation({
    tripMode: 'local',
    totalKm: 60,
    tripDays: 1,
    vehicleName: 'Swift Dzire',
    vehicleTariff: { local_rent: 1500, local_included_km: 80, local_extra_km_rate: 12, driver_bata: 0 },
    tariffRule: { method: 'day_rent', toll_mode: 'per_trip', toll_value: 0, parking_mode: 'per_trip', parking_value: 0 },
  });
  assert.equal(explicitZero.warnings.length, 0);
  assert.equal(explicitZero.toll_is_estimate, true);
  assert.equal(explicitZero.parking_is_estimate, true);
  assert.equal(explicitZero.final_amount_paise, 150000);

  // 3. Local Trip with included KM + extra KM (no double charging) + auto toll/parking estimates
  const localOver = computeUnifiedQuotation({
    tripMode: 'local',
    totalKm: 110,
    tripDays: 1,
    stopsCount: 4,
    vehicleName: 'Toyota Innova',
    vehicleTariff: { local_rent: 2500, local_included_km: 80, local_extra_km_rate: 18, driver_bata: 400 },
    tariffRule: { method: 'day_rent', toll_mode: 'per_km', toll_value: 2, parking_mode: 'per_stop', parking_value: 50 },
  });
  // rent=2500, extra=(110-80)*18=540, total_rental=3040, batta=400, toll=110*2=220, parking=4*50=200 => 3860
  assert.equal(localOver.included_km, 80);
  assert.equal(localOver.extra_km, 30);
  assert.equal(localOver.total_rental_paise, 304000);
  assert.equal(localOver.toll_paise, 22000);
  assert.equal(localOver.parking_paise, 20000);
  assert.equal(localOver.driver_bata_paise, 40000);
  assert.equal(localOver.final_amount_paise, 386000);

  // 4. Multi-Day scales per-day batta, toll, parking by chargeable days & honours min_billing_days
  const multi = computeUnifiedQuotation({
    tripMode: 'multi_day',
    totalKm: 600,
    tripDays: 2,
    vehicleName: 'Innova Crysta',
    vehicleTariff: { day_rent: 3000, included_km: 250, extra_km_rate: 18, driver_bata: 500, min_billing_days: 3, multi_day_tariff_method: 'day_rent' },
    tariffRule: { method: 'day_rent', toll_mode: 'per_day', toll_value: 300, parking_mode: 'per_day', parking_value: 150 },
  });
  assert.equal(multi.chargeable_days, 3);
  // 3 days rent=9000, included=750km (extra=0), batta=1500, toll=900, parking=450 => 11850
  assert.equal(multi.total_rental_paise, 900000);
  assert.equal(multi.driver_bata_paise, 150000);
  assert.equal(multi.toll_paise, 90000);
  assert.equal(multi.parking_paise, 45000);
  assert.equal(multi.final_amount_paise, 1185000);

  // 5. Admin adjustments REPLACE (never double-charge) automatic batta, toll & parking
  const overridden = computeUnifiedQuotation({
    tripMode: 'local',
    totalKm: 110,
    tripDays: 1,
    stopsCount: 4,
    vehicleName: 'Toyota Innova',
    vehicleTariff: { local_rent: 2500, local_included_km: 80, local_extra_km_rate: 18, driver_bata: 400 },
    tariffRule: { method: 'day_rent', toll_mode: 'per_km', toll_value: 2, parking_mode: 'per_stop', parking_value: 50 },
    adminAdjustments: { driver_bata: 600, toll: 350, parking: 100, discount: 90 },
  });
  assert.equal(overridden.driver_bata_source, 'ADMIN_OVERRIDE');
  assert.equal(overridden.toll_source, 'ADMIN_OVERRIDE');
  assert.equal(overridden.toll_is_estimate, false);
  assert.equal(overridden.parking_is_estimate, false);
  // 3040 + 600 + 350 + 100 - 90 = 4000
  assert.equal(overridden.final_amount_paise, 400000);

  // 6. Advanced Upgrade TEST 1: Day-rent within included KM (3d, 700 km -> ₹0 extra KM!)
  const t1 = computeUnifiedQuotation({
    tripMode: 'multi_day',
    totalKm: 700,
    tripDays: 3,
    vehicleName: 'Swift Dzire',
    tariffRule: { method: 'day_rent', day_rent: 1600, included_km: 250, extra_km_rate: 11, driver_bata_per_day: 200, toll_value: 0, parking_value: 0 },
  });
  assert.equal(t1.base_rental_paise, 480000);
  assert.equal(t1.included_km, 750);
  assert.equal(t1.extra_km, 0);
  assert.equal(t1.extra_km_charge_paise, 0);
  assert.equal(t1.driver_bata_paise, 60000);
  assert.equal(t1.final_amount_paise, 540000);

  // 7. Advanced Upgrade TEST 2: Pooled Multi-Day Day-Rent exceeding included KM
  // (3d, 900 km total = Day1 400 + Day2 200 + Day3 300 -> 150 extra, NOT 200!)
  const t2 = computeUnifiedQuotation({
    tripMode: 'multi_day',
    totalKm: 900,
    tripDays: 3,
    vehicleName: 'Swift Dzire',
    tariffRule: { method: 'day_rent', day_rent: 1600, included_km: 250, extra_km_rate: 11, driver_bata_per_day: 200 },
    adminAdjustments: { toll: 500, parking: 100 },
    dayBreakdown: [{ day_number: 1, total_km: 400 }, { day_number: 2, total_km: 200 }, { day_number: 3, total_km: 300 }],
  });
  assert.equal(t2.base_rental_paise, 480000);
  assert.equal(t2.extra_km, 150);
  assert.equal(t2.extra_km_charge_paise, 165000);
  assert.equal(t2.driver_bata_paise, 60000);
  assert.equal(t2.toll_paise, 50000);
  assert.equal(t2.parking_paise, 10000);
  assert.equal(t2.fuel_charge_paise, 0);
  assert.equal(t2.final_amount_paise, 765000);

  // 8. TEST 3: KM-based tariff (900 km * ₹16 = ₹14,400 before batta/toll/parking; zero day rent!)
  const t3 = computeUnifiedQuotation({
    tripMode: 'multi_day',
    totalKm: 900,
    tripDays: 3,
    vehicleName: 'Toyota Innova',
    vehicleTariff: { day_rent: 9999, km_rate: 16, driver_bata: 200, multi_day_tariff_method: 'km_wise' },
    tariffRule: { toll_value: 0, parking_value: 0 },
    adminAdjustments: { toll: 500, parking: 100 },
  });
  assert.equal(t3.base_rental_paise, 1440000);
  assert.equal(t3.extra_km_charge_paise, 0);
  assert.equal(t3.driver_bata_paise, 60000);
  assert.equal(t3.final_amount_paise, 1560000);

  // 9. TEST 5 & TEST 7: Custom applicable driver days & separate local tariff profile
  const tLocal = computeUnifiedQuotation({
    tripMode: 'local',
    totalKm: 100,
    tripDays: 1,
    driverDays: 2,
    vehicleName: 'Maruti Ertiga',
    vehicleTariff: { local_tariff_method: 'km_wise', local_km_rate: 15, local_driver_bata: 250, driver_bata: 500, day_rent: 3000 },
    tariffRule: { method: 'day_rent', toll_value: 0, parking_value: 0 },
  });
  assert.equal(tLocal.method, 'km_wise');
  assert.equal(tLocal.base_rental_paise, 150000);
  assert.equal(tLocal.driver_bata_paise, 50000); // 2 * 250
  assert.equal(tLocal.final_amount_paise, 200000);
});

test('Auto 300km threshold switch matches Method A (<= threshold) and Method B (> threshold)', async () => {
  const { computeUnifiedQuotation } = await import('../store/pricingEngine.js');
  const rule = {
    method: 'legacy_fuel',
    day_rent: 1600,
    included_km: 300,
    fuel_cost_per_km: 11,
    km_rate: 16,
    driver_bata_per_day: 200,
    toll_value: 0,
    parking_value: 0,
  };

  // Below 300 km (250 km): Day Rent ₹1,600 + Fuel ₹2,750 + Batta ₹200 = ₹4,550
  const below = computeUnifiedQuotation({ tripMode: 'one_day', totalKm: 250, tripDays: 1, vehicleName: 'Swift Dzire', tariffRule: rule });
  assert.equal(below.legacy_applied_method, 1);
  assert.equal(below.is_per_km_applied, false);
  assert.equal(below.method_label, 'Day Rent + Fuel + Driver Batta');
  assert.equal(below.base_rental_paise, 160000);
  assert.equal(below.fuel_charge_paise, 275000);
  assert.equal(below.driver_bata_paise, 20000);
  assert.equal(below.final_amount_paise, 455000);

  // Exactly 300 km: STILL Method A -> ₹1,600 + ₹3,300 + ₹200 = ₹5,100
  const exact = computeUnifiedQuotation({ tripMode: 'one_day', totalKm: 300, tripDays: 1, vehicleName: 'Swift Dzire', tariffRule: rule });
  assert.equal(exact.legacy_applied_method, 1);
  assert.equal(exact.is_per_km_applied, false);
  assert.equal(exact.final_amount_paise, 510000);

  // Above 300 km (450 km): Method B -> ₹7,200 + ₹200 = ₹7,400 (NO day rent, NO fuel!)
  const above = computeUnifiedQuotation({ tripMode: 'one_day', totalKm: 450, tripDays: 1, vehicleName: 'Swift Dzire', tariffRule: rule });
  assert.equal(above.legacy_applied_method, 2);
  assert.equal(above.is_per_km_applied, true);
  assert.equal(above.method_label, 'Per-KM Charge + Driver Batta');
  assert.equal(above.base_rental_paise, 720000);
  assert.equal(above.fuel_charge_paise, 0);
  assert.equal(above.driver_bata_paise, 20000);
  assert.equal(above.final_amount_paise, 740000);

  // Custom configurable threshold (200 km) + toll + parking + other expenses + custom driver days
  const custom = computeUnifiedQuotation({
    tripMode: 'local',
    totalKm: 250,
    tripDays: 1,
    driverDays: 2,
    vehicleName: 'Toyota Innova',
    vehicleTariff: { local_included_km: 200, local_km_rate: 18, local_driver_bata: 300 },
    tariffRule: rule,
    adminAdjustments: { toll: 200, parking: 50, other: 150, other_label: 'Hill Entry' },
  });
  // 250 > 200 -> Method B: 250*18 = 4500 + 2*300(600) + 400 = 5500
  assert.equal(custom.legacy_applied_method, 2);
  assert.equal(custom.fuel_charge_paise, 0);
  assert.equal(custom.final_amount_paise, 550000);
});
