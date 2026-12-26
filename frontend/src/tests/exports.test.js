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

test('buildLocalWhatsAppText uses 2-decimal km & matches unified template (AUD-004, AUD-021)', () => {
  const calc = calculateTripTariff({
    actual_km: 384.96,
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
    total_km: 384.96,
    total_cost: calc.final_amount,
    details: {
      legs: [
        { from: 'Madurai', to: 'Rameswaram', distance_km: 172.46, duration_min: 180 },
        { from: 'Rameswaram', to: 'Madurai', distance_km: 212.50, duration_min: 210 },
      ],
      calculation: calc,
    },
  });
  assert.ok(text.includes('172.46 km'));
  assert.ok(text.includes('84.96 km'));
  assert.ok(!text.includes('85.0 km'));
  assert.ok(text.includes('_Formula:'));
  assert.ok(text.includes('₹6,969.12'));
});

test('buildLocalWhatsAppText includes multi-day min_day_adjustment & package charges (AUD-003)', () => {
  const tour = calculateMultiDayTour(
    [{ day_number: 1, title: 'Day 1', actual_km: 200, tariff_method: 'day_rent', day_rent: 3000, included_km: 250, extra_km_rate: 16, driver_bata: 500 }],
    2,
    { toll: 500, permit: 250 }
  );
  const text = buildLocalWhatsAppText({
    title: 'Short Tour',
    vehicle_name: 'Maruti Ertiga',
    is_multiday: true,
    total_km: tour.total_distance_km,
    total_cost: tour.final_amount,
    details: {
      days: tour.days,
      summary: {
        days_count: tour.days_count,
        chargeable_days: tour.chargeable_days,
        base_rental: tour.base_rental,
        extra_km_charge: tour.extra_km_charge,
        fuel_charge: tour.fuel_charge,
        driver_bata_total: tour.driver_bata_total,
        min_day_adjustment: tour.min_day_adjustment,
        additional_charges_total: tour.additional_charges_total,
      },
    },
  });
  assert.ok(text.includes('Min Billing Day Adjustment: ₹3,500.00'));
  assert.ok(text.includes('Package Additional Charges: ₹750.00'));
  assert.ok(text.includes('GRAND TOTAL: ₹7,750.00'));
});
