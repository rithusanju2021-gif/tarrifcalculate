import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocalWhatsAppText,
  buildWhatsAppUrl,
  formatKm,
} from '../services/exportService.js';
import { calculateTripTariff, calculateMultiDayTour } from '../store/pricingEngine.js';

test('formatKm always preserves 2-decimal precision (AUD-004)', () => {
  assert.equal(formatKm(84.96), '84.96');
  assert.equal(formatKm(172.46), '172.46');
  assert.equal(formatKm(300), '300.00');
});

test('buildWhatsAppUrl prepends India +91 for 10-digit Indian numbers (AUD-030)', () => {
  assert.ok(buildWhatsAppUrl('Hello', '9876543210').startsWith('https://wa.me/919876543210?text='));
  assert.ok(buildWhatsAppUrl('Hello', '+91 98765 43210').startsWith('https://wa.me/919876543210?text='));
  assert.ok(buildWhatsAppUrl('Hello', '').startsWith('https://wa.me/?text='));
});

test('buildLocalWhatsAppText shows ONLY Total Coverage KM and hides internal leg/sightseeing/formula details', () => {
  const calc = calculateTripTariff({
    actual_km: 344.96,
    local_sightseeing_km: 40,
    trip_days: 1,
    tariff_method: 'day_rent',
    day_rent: 4500,
    included_km: 300,
    extra_km_rate: 22,
    driver_bata: 600,
  });
  const text = buildLocalWhatsAppText({
    title: 'Madurai Tour',
    vehicle_name: 'Innova Crysta',
    is_multiday: false,
    total_km: calc.total_coverage_km,
    total_cost: calc.final_amount,
    details: {
      legs: [
        { from: 'Madurai', to: 'Rameswaram', distance_km: 172.46, duration_min: 180, source: 'LIVE' },
        { from: 'Rameswaram', to: 'Madurai', distance_km: 172.50, duration_min: 210, source: 'MANUAL' },
      ],
      calculation: calc,
    },
  });
  assert.ok(text.includes('*Total Coverage KM:* 384.96 km'));
  assert.ok(text.includes('84.96 km'));
  assert.ok(text.includes('₹6,969.12'));
  assert.ok(!text.includes('172.46'));
  assert.ok(!text.includes('344.96'));
  assert.ok(!text.includes('40.00 km'));
  assert.ok(!text.includes('Route Breakdown'));
  assert.ok(!text.includes('_Formula:'));
  assert.ok(!text.includes('LIVE'));
  assert.ok(!text.includes('MANUAL'));
});

test('buildLocalWhatsAppText includes multi-day min_day_adjustment, package charges & hides per-day routes/KM', () => {
  const tour = calculateMultiDayTour(
    [
      { day_number: 1, title: 'Day 1', actual_km: 180, local_sightseeing_km: 20, tariff_method: 'day_rent', day_rent: 3000, included_km: 250, extra_km_rate: 16, driver_bata: 500, stops: [{ name: 'Madurai' }, { name: 'Rameswaram' }] },
    ],
    2,
    { toll: 500, permit: 250 }
  );
  assert.equal(tour.total_coverage_km, 200);
  const text = buildLocalWhatsAppText({
    title: 'Short Tour',
    vehicle_name: 'Maruti Ertiga',
    is_multiday: true,
    total_km: tour.total_coverage_km,
    total_cost: tour.final_amount,
    details: {
      days: tour.days,
      summary: {
        days_count: tour.days_count,
        chargeable_days: tour.chargeable_days,
        total_coverage_km: tour.total_coverage_km,
        total_distance_km: tour.total_distance_km,
        base_rental: tour.base_rental,
        extra_km_charge: tour.extra_km_charge,
        fuel_charge: tour.fuel_charge,
        driver_bata_total: tour.driver_bata_total,
        min_day_adjustment: tour.min_day_adjustment,
        additional_charges_total: tour.additional_charges_total,
      },
    },
  });
  assert.ok(text.includes('*Total Coverage KM:* 200.00 km'));
  assert.ok(text.includes('Min Billing Day Adjustment: ₹3,500.00'));
  assert.ok(text.includes('Other Applicable Charges: ₹750.00'));
  assert.ok(text.includes('GRAND TOTAL: ₹7,750.00'));
  assert.ok(!text.includes('Madurai -> Rameswaram'));
  assert.ok(!text.includes('180.00'));
  assert.ok(!text.includes('20.00 km'));
});
