import test from 'node:test';
import assert from 'node:assert/strict';
import { hasValidCoordinates, validateVehicleForm, validateConfigBackup } from './validators.js';

test('hasValidCoordinates checks finite bounds strictly', () => {
  assert.equal(hasValidCoordinates({ lat: 9.92, lng: 78.11 }), true);
  assert.equal(hasValidCoordinates({ lat: null, lng: 78.11 }), false);
  assert.equal(hasValidCoordinates({ lat: 120, lng: 78.11 }), false);
  assert.equal(hasValidCoordinates({ lat: NaN, lng: 78.11 }), false);
});

test('validateVehicleForm catches bad vehicle configs', () => {
  const valid = validateVehicleForm({
    name: 'Innova Crysta',
    seating_capacity: 7,
    day_rent: 4500,
    included_km: 300,
    extra_km_rate: 22,
    km_rate: 22,
    min_km_per_day: 300,
    fuel_cost_per_km: 18,
    driver_bata: 600,
    min_billing_days: 1,
    one_day_tariff_method: 'day_rent',
    multi_day_tariff_method: 'per_km',
  });
  assert.deepEqual(valid, []);

  const bad = validateVehicleForm({
    name: '  ',
    seating_capacity: 0,
    day_rent: -100,
    included_km: 250,
    extra_km_rate: 10,
    km_rate: 10,
    min_km_per_day: 250,
    fuel_cost_per_km: 10,
    driver_bata: 400,
    min_billing_days: 0,
    one_day_tariff_method: 'invalid',
    multi_day_tariff_method: 'per_km',
  });
  assert.equal(bad.length, 5);
});

test('validateConfigBackup validates schema and catches invalid rates', () => {
  assert.equal(validateConfigBackup([]).ok, false);
  assert.equal(validateConfigBackup({}).ok, false);
  assert.equal(validateConfigBackup({ vehicles: [{ name: 'Dzire', tariff: { day_rent: -50 } }] }).ok, false);
  const ok = validateConfigBackup({ vehicles: [{ name: 'Dzire', tariff: { day_rent: 2200 } }], company: { name: 'RTT' } });
  assert.equal(ok.ok, true);
  assert.equal(ok.summary.vehicleCount, 1);
  assert.equal(ok.summary.hasCompany, true);
});
