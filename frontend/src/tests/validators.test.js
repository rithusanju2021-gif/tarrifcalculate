import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasValidCoordinates,
  parseNonNeg,
  validateVehicleForm,
  validateConfigBackup,
} from '../utils/validators.js';

test('hasValidCoordinates rejects blanks, nulls, NaN, and out-of-range coordinates (AUD-010)', () => {
  assert.equal(hasValidCoordinates({ lat: 9.92, lng: 78.11 }), true);
  assert.equal(hasValidCoordinates({ lat: 0, lng: 0 }), true);
  assert.equal(hasValidCoordinates({ lat: '', lng: '' }), false);
  assert.equal(hasValidCoordinates({ lat: '   ', lng: '78.11' }), false);
  assert.equal(hasValidCoordinates({ lat: null, lng: 78.11 }), false);
  assert.equal(hasValidCoordinates({ lat: 120, lng: 78.11 }), false);
  assert.equal(hasValidCoordinates({ lat: NaN, lng: 78.11 }), false);
});

test('parseNonNeg clamps negatives and invalid values cleanly (AUD-009)', () => {
  assert.equal(parseNonNeg('-500', 0), 0);
  assert.equal(parseNonNeg('1,250.5', 0), 1250.5);
  assert.equal(parseNonNeg('', 0), 0);
  assert.equal(parseNonNeg('abc', 0), 0);
  assert.equal(parseNonNeg(0, 250), 0);
});

test('validateVehicleForm catches bad and blank numeric vehicle configs', () => {
  const valid = validateVehicleForm({
    name: 'Innova Crysta',
    seating_capacity: 7,
    day_rent: 4500,
    included_km: 0, // legitimate 0 must pass!
    extra_km_rate: 22,
    km_rate: 22,
    min_km_per_day: 0,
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
    day_rent: '',
    included_km: -5,
    extra_km_rate: 10,
    km_rate: 10,
    min_km_per_day: 250,
    fuel_cost_per_km: 10,
    driver_bata: 400,
    min_billing_days: 0,
    one_day_tariff_method: 'invalid',
    multi_day_tariff_method: 'per_km',
  });
  assert.equal(bad.length, 6);
});

test('validateConfigBackup validates extended fields and rejects malformed imports (AUD-013)', () => {
  assert.equal(validateConfigBackup([]).ok, false);
  assert.equal(validateConfigBackup({}).ok, false);
  assert.equal(validateConfigBackup({ vehicles: [{ name: 'Dzire', tariff: { day_rent: -50 } }] }).ok, false);
  assert.equal(validateConfigBackup({ vehicles: [{ name: 'Dzire', tariff: { min_km_per_day: -10 } }] }).ok, false);
  assert.equal(validateConfigBackup({ vehicles: [{ name: 'Dzire', tariff: { one_day_tariff_method: 'bogus' } }] }).ok, false);
  assert.equal(validateConfigBackup({ vehicles: [{ name: 'Dzire', seating_capacity: 0 }] }).ok, false);
  assert.equal(validateConfigBackup({ company: { name: 12345 } }).ok, false);

  const ok = validateConfigBackup({
    vehicles: [{ name: 'Dzire', seating_capacity: 4, is_active: true, tariff: { day_rent: 2200, included_km: 0 } }],
    company: { name: 'Rithish Tours & Travels' },
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.summary.vehicleCount, 1);
  assert.equal(ok.summary.hasCompany, true);
});
