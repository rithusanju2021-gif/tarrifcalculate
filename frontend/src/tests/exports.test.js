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

test('buildLocalWhatsAppText renders one-day Day-Rent with fuel & complete expense breakdown', () => {
  const calc = calculateTripTariff({
    actual_km: 280.5,
    trip_days: 2,
    tariff_method: 'day_rent_fuel',
    day_rent: 3000,
    fuel_cost_per_km: 12.5,
    driver_bata: 999,
    driver_bata_mode: 'total',
    manual_driver_bata_total: 800,
    additional_charges: { toll: 300, parking: 120, additional: 200, other: 80, other_label: 'Hill Entry' },
  });
  const text = buildLocalWhatsAppText({
    title: 'Madurai Two-Day Day-Rent',
    vehicle_name: 'Innova Crysta',
    customer_safe: false,
    is_multiday: false,
    total_km: calc.total_coverage_km,
    total_cost: calc.final_amount,
    details: { calculation: calc },
  });
  assert.ok(text.includes('*Total Distance:* 280.50 km'));
  assert.ok(text.includes('Tariff Breakdown (Day-Rent)'));
  assert.ok(text.includes('Base Rent: ₹6,000.00'));
  assert.ok(text.includes('Fuel Charges: ₹3,506.25'));
  assert.ok(text.includes('Driver Batta (Manual Total): ₹800.00'));
  assert.ok(text.includes('Toll: ₹300.00'));
  assert.ok(text.includes('Parking: ₹120.00'));
  assert.ok(text.includes('Additional Charges: ₹200.00'));
  assert.ok(text.includes('Hill Entry: ₹80.00'));
  assert.ok(text.includes('GRAND TOTAL: ₹11,006.25'));
});

test('buildLocalWhatsAppText renders Day-Rent included KM scope, extra KM & custom expenses', () => {
  const calc = calculateTripTariff({
    actual_km: 620,
    trip_days: 2,
    tariff_method: 'day_rent',
    day_rent: 3000,
    included_km: 500,
    included_km_scope: 'per_trip',
    extra_km_rate: 18,
    driver_bata: 500,
    bata_days: 2,
    additional_charges: { custom_expenses: [{ label: 'Forest Pass', amount: 350 }] },
  });
  const text = buildLocalWhatsAppText({
    title: 'Two-Day Per-Trip Included KM',
    vehicle_name: 'Custom SUV',
    customer_safe: false,
    is_multiday: false,
    total_km: calc.total_coverage_km,
    total_cost: calc.final_amount,
    details: { calculation: calc },
  });
  assert.ok(text.includes('Base Rent: ₹6,000.00'));
  assert.ok(text.includes('Included KM (entire trip): 500.00 km'));
  assert.ok(text.includes('Extra KM: 120.00 km'));
  assert.ok(text.includes('Extra KM Charges: ₹2,160.00'));
  assert.ok(text.includes('Driver Batta (2 day(s)): ₹1,000.00'));
  assert.ok(text.includes('Forest Pass: ₹350.00'));
  assert.ok(text.includes('GRAND TOTAL: ₹9,510.00'));
});

test('buildLocalWhatsAppText renders Local Sightseeing without seating capacity', () => {
  const calc = calculateTripTariff({
    actual_km: 80,
    trip_days: 1,
    tariff_method: 'day_rent_fuel',
    day_rent: 1500,
    fuel_cost_per_km: 12,
    driver_bata: 300,
    additional_charges: { parking: 100, other: 50, other_label: 'Entry' },
  });
  const text = buildLocalWhatsAppText({
    title: 'Madurai Local Tour',
    vehicle_name: 'Toyota Innova Crysta',
    seating_capacity: 7,
    tour_type: 'local_sightseeing',
    customer_safe: false,
    is_multiday: false,
    total_km: 80,
    total_cost: calc.final_amount,
    details: { tour_type: 'local_sightseeing', calculation: calc },
  });
  assert.ok(text.includes('*Trip Type:* Local Sightseeing'));
  assert.ok(text.includes('*Vehicle:* Toyota Innova Crysta'));
  assert.ok(!text.includes('Seater') && !text.includes('Seats'));
  assert.ok(text.includes('Fuel Charges: ₹960.00'));
  assert.ok(text.includes('GRAND TOTAL: ₹2,910.00'));
});

test('buildLocalWhatsAppText renders multi-day day-wise summary & combined expenses', () => {
  const tour = calculateMultiDayTour(
    [
      { day_number: 1, title: 'Day 1', actual_km: 200, tariff_method: 'km_wise', km_rate: 18, driver_bata: 400, additional_charges: { toll: 150 } },
      { day_number: 2, title: 'Day 2', actual_km: 250, tariff_method: 'day_rent_fuel', day_rent: 3000, fuel_cost_per_km: 12, driver_bata: 500, additional_charges: { parking: 100 } },
    ],
    2,
    { additional: 250 }
  );
  const text = buildLocalWhatsAppText({
    title: 'Mixed 2-Day Tour',
    vehicle_name: 'Maruti Ertiga',
    customer_safe: false,
    is_multiday: true,
    total_km: tour.total_coverage_km,
    total_cost: tour.final_amount,
    details: {
      days: tour.days,
      summary: tour,
    },
  });
  assert.ok(text.includes('*Total Distance:* 450.00 km'));
  assert.ok(text.includes('Day 1 (KM-Based, 200.00 km): ₹4,150.00'));
  assert.ok(text.includes('Day 2 (Day-Rent, 250.00 km): ₹6,600.00'));
  assert.ok(text.includes('Base Rental Charges: ₹3,000.00'));
  assert.ok(text.includes('Distance Charges (KM-Based): ₹3,600.00'));
  assert.ok(text.includes('Toll: ₹150.00'));
  assert.ok(text.includes('Parking: ₹100.00'));
  assert.ok(text.includes('Additional Charges: ₹250.00'));
  assert.ok(text.includes('GRAND TOTAL: ₹11,000.00'));
});

test('buildLocalWhatsAppText defaults to strict customer-safe format without leg KM, daily KM, or formulas', () => {
  const text = buildLocalWhatsAppText({
    title: 'South India Customer Tour',
    quotation_number: 'RTT-20261230-4321',
    vehicle_name: 'Toyota Innova Crysta',
    seating_capacity: 7,
    tour_type: 'multi_day',
    is_multiday: true,
    total_km: 620,
    total_cost: 12850,
    customer: { name: 'Arun', phone: '9876543210', pickup_date: '2026-12-31' },
    details: {
      starting_location: 'Madurai',
      destination_summary: ['Madurai', 'Rameswaram', 'Kanyakumari'],
      duration_label: '3 Days',
      itinerary_names_only: [
        { day_number: 1, title: 'Day 1', places: ['Madurai', 'Rameswaram'], overnight_halt: 'Rameswaram' },
        { day_number: 2, title: 'Day 2', places: ['Rameswaram', 'Kanyakumari'], overnight_halt: 'Kanyakumari' },
      ],
      customer_charges: {
        total_rental: 9900,
        toll: 900,
        toll_is_estimate: true,
        parking: 450,
        parking_is_estimate: true,
        driver_bata: 1600,
        other: 0,
        discount: 0,
        final_amount: 12850,
      },
    },
  });
  assert.ok(text.includes('RTT-20261230-4321'));
  assert.ok(text.includes('Total KM Coverage:* 620.00 km'));
  assert.ok(text.includes('Total Rental: ₹9,900.00'));
  assert.ok(text.includes('Toll Charges (Est.): ₹900.00'));
  assert.ok(text.includes('Parking Charges (Est.): ₹450.00'));
  assert.ok(text.includes('Driver Batta: ₹1,600.00'));
  assert.ok(text.includes('FINAL TRIP AMOUNT: ₹12,850.00'));
  assert.ok(!text.includes('×'));
  assert.ok(!text.includes('Included KM'));
  assert.ok(!text.includes('Extra KM'));
  assert.ok(!text.includes('Seater') && !text.includes('Seats'));
  assert.ok(!text.includes('Day 1 ('));
});
