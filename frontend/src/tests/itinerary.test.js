import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeLegKey,
  reorderArray,
  renumberDays,
  buildRoutePairs,
  computeOverallRouteStatus,
  cloneDayWithFreshIds,
  validateStopInput,
  pruneOverridesForStop,
  markLegsNeedingRecalcForStop,
  recomputeLegSummary,
  mergeLegsPreservingValid,
} from '../utils/itinerary.js';

test('buildRoutePairs handles one-way and round-trip stops', () => {
  const stops = [{ id: 'a', name: 'Madurai' }, { id: 'b', name: 'Rameswaram' }, { id: 'c', name: 'Dhanushkodi' }];
  assert.equal(buildRoutePairs(stops, false).length, 2);
  const rt = buildRoutePairs(stops, true);
  assert.equal(rt.length, 3);
  assert.equal(rt[2].from.id, 'c');
  assert.equal(rt[2].to.id, 'a');
});

test('computeOverallRouteStatus classifies all 6 route statuses accurately', () => {
  assert.equal(computeOverallRouteStatus([{ success: true, source: 'LIVE' }]), 'LIVE');
  assert.equal(computeOverallRouteStatus([{ success: true, source: 'CACHED' }]), 'CACHED');
  assert.equal(computeOverallRouteStatus([{ success: true, source: 'MANUAL' }]), 'MANUAL');
  assert.equal(computeOverallRouteStatus([{ success: true, source: 'LIVE' }, { success: true, source: 'MANUAL' }]), 'MIXED');
  assert.equal(computeOverallRouteStatus([{ success: true, source: 'LIVE' }, { success: false, source: 'UNAVAILABLE' }]), 'PARTIAL');
  assert.equal(computeOverallRouteStatus([{ success: false, source: 'UNAVAILABLE' }]), 'UNAVAILABLE');
});

test('cloneDayWithFreshIds remaps manual override leg keys without collision', () => {
  const src = {
    id: 'day-1',
    title: 'Heritage Day',
    stops: [{ id: 's1', name: 'A' }, { id: 's2', name: 'B' }],
    manualOverrides: { 's1::s2': 45 },
    legs: [{ leg_key: 's1::s2', distance_km: 45 }],
  };
  const copy = cloneDayWithFreshIds(src, 999);
  assert.notEqual(copy.id, src.id);
  const expectedKey = makeLegKey(copy.stops[0], copy.stops[1]);
  assert.equal(copy.manualOverrides[expectedKey], 45);
  assert.equal(copy.legs[0].leg_key, expectedKey);
  assert.deepEqual(renumberDays(reorderArray([{ id: 'd1', day_number: 1 }, { id: 'd2', day_number: 2 }], 1, 0)).map((d) => `${d.id}:${d.day_number}`), ['d2:1', 'd1:2']);
});

test('validateStopInput rejects empty names, partial coords, and invalid ranges', () => {
  assert.equal(validateStopInput({ name: '   ' }).ok, false);
  assert.equal(validateStopInput({ name: 'Madurai', lat: 9.92 }).ok, false);
  assert.equal(validateStopInput({ name: 'Invalid', lat: 120, lng: 78 }).ok, false);
  const okManual = validateStopInput({ name: 'Custom Temple' });
  assert.equal(okManual.ok, true);
  assert.equal(okManual.lat, null);
  const okCoords = validateStopInput({ name: 'Madurai', lat: '9.9252', lng: '78.1198', state: 'Tamil Nadu' });
  assert.equal(okCoords.ok, true);
  assert.equal(okCoords.lat, 9.9252);
});

test('pruneOverridesForStop removes only legs touching edited or deleted stop', () => {
  const overrides = { 's1::s2': 170, 's2::s3': 20, 's3::s4': 15 };
  assert.deepEqual(pruneOverridesForStop(overrides, 's2'), { 's3::s4': 15 });
  assert.deepEqual(pruneOverridesForStop(overrides, 's9'), overrides);
});

test('mergeLegsPreservingValid preserves prior LIVE/CACHED legs on transient failure without resurrecting cleared MANUAL or mismatched edits', () => {
  const prevLegs = [
    { from: 'Madurai', to: 'Rameswaram', leg_key: 's1::s2', distance_km: 173.4, duration_min: 195, source: 'LIVE', success: true },
    { from: 'Rameswaram', to: 'Dhanushkodi', leg_key: 's2::s3', distance_km: 20, duration_min: 30, source: 'MANUAL', success: true },
    { from: 'Dhanushkodi', to: 'Pamban', leg_key: 's3::s4', distance_km: 31.2, duration_min: 40, source: 'CACHED', success: true },
  ];

  // Transient failure on same endpoints preserves LIVE and CACHED, does NOT resurrect cleared MANUAL
  const nextFailed = [
    { from: 'Madurai', to: 'Rameswaram', leg_key: 's1::s2', distance_km: 0, duration_min: 0, source: 'UNAVAILABLE', success: false, error: 'timeout' },
    { from: 'Rameswaram', to: 'Dhanushkodi', leg_key: 's2::s3', distance_km: 0, duration_min: 0, source: 'UNAVAILABLE', success: false, error: 'timeout' },
    { from: 'Dhanushkodi', to: 'Pamban', leg_key: 's3::s4', distance_km: 0, duration_min: 0, source: 'UNAVAILABLE', success: false, error: 'timeout' },
    { from: 'Pamban', to: 'Kanyakumari', leg_key: 's4::s5', distance_km: 0, duration_min: 0, source: 'UNAVAILABLE', success: false, error: 'timeout' },
  ];

  const merged = mergeLegsPreservingValid(prevLegs, nextFailed);
  assert.equal(merged.preservedCount, 2);
  assert.equal(merged.failedCount, 2);
  assert.equal(merged.hasRoutingError, true);
  assert.equal(merged.legs[0].distance_km, 173.4);
  assert.equal(merged.legs[0].preserved_from_error, true);
  assert.equal(merged.legs[1].distance_km, 0);
  assert.equal(merged.legs[1].source, 'UNAVAILABLE');
  assert.equal(merged.legs[2].distance_km, 31.2);
  assert.equal(merged.legs[3].distance_km, 0);
  assert.equal(merged.totalKm, 204.6);
  assert.equal(merged.autoTotalKm, 204.6);
  assert.equal(merged.routeSource, 'PARTIAL');

  // Edited endpoint name (same stop id) must NEVER inherit old distance
  const edited = [{ from: 'Madurai', to: 'Kodaikanal', leg_key: 's1::s2', distance_km: 0, duration_min: 0, source: 'UNAVAILABLE', success: false, error: 'timeout' }];
  const mergedEdited = mergeLegsPreservingValid(prevLegs, edited);
  assert.equal(mergedEdited.preservedCount, 0);
  assert.equal(mergedEdited.failedCount, 1);
  assert.equal(mergedEdited.legs[0].distance_km, 0);
  assert.equal(mergedEdited.routeSource, 'UNAVAILABLE');
});

test('markLegsNeedingRecalcForStop keeps manual values on edited legs and preserves unrelated legs', () => {
  const legs = [
    { from: 'Start Village', to: 'Stop Two', leg_key: 's1::s2', distance_km: 42, duration_min: 63, source: 'MANUAL', success: true, calculation_status: 'MANUAL', last_updated: '2026-12-26T00:00:00Z' },
    { from: 'Stop Two', to: 'Stop Three', leg_key: 's2::s3', distance_km: 18.5, duration_min: 25, source: 'LIVE', success: true, calculation_status: 'CALCULATED', last_updated: '2026-12-26T00:00:00Z' },
    { from: 'Stop Three', to: 'Stop Four', leg_key: 's3::s4', distance_km: 95, duration_min: 142.5, source: 'MANUAL', success: true, calculation_status: 'MANUAL', last_updated: '2026-12-26T00:00:00Z' },
  ];
  const overrides = { 's1::s2': 42, 's3::s4': 95 };
  const edited = { id: 's2', name: 'Dubai Marina', lat: 25.0805, lng: 55.1403 };
  const marked = markLegsNeedingRecalcForStop(legs, 's2', edited, overrides);

  // Changed manual leg keeps distance and is flagged NEEDS_RECALCULATION
  assert.equal(marked[0].to, 'Dubai Marina');
  assert.equal(marked[0].to_lat, 25.0805);
  assert.equal(marked[0].distance_km, 42);
  assert.equal(marked[0].source, 'MANUAL');
  assert.equal(marked[0].needs_recalculation, true);
  assert.equal(marked[0].calculation_status, 'NEEDS_RECALCULATION');

  // Changed automatic leg is marked PENDING
  assert.equal(marked[1].from, 'Dubai Marina');
  assert.equal(marked[1].needs_recalculation, true);
  assert.equal(marked[1].calculation_status, 'PENDING');

  // Unrelated manual leg is 100% untouched
  assert.deepEqual(marked[2], legs[2]);

  // Background refresh keeps NEEDS_RECALCULATION flag on flagged manual leg
  const nextRaw = [
    { from: 'Start Village', to: 'Dubai Marina', leg_key: 's1::s2', distance_km: 42, duration_min: 63, source: 'MANUAL', success: true },
    { from: 'Dubai Marina', to: 'Stop Three', leg_key: 's2::s3', distance_km: 30, duration_min: 40, source: 'LIVE', success: true },
    { from: 'Stop Three', to: 'Stop Four', leg_key: 's3::s4', distance_km: 95, duration_min: 142.5, source: 'MANUAL', success: true },
  ];
  const merged = mergeLegsPreservingValid(marked, nextRaw, overrides);
  assert.equal(merged.legs[0].needs_recalculation, true);
  assert.equal(merged.legs[0].calculation_status, 'NEEDS_RECALCULATION');
  assert.equal(merged.legs[0].distance_km, 42);
  assert.equal(merged.legs[1].needs_recalculation, false);
  assert.equal(merged.legs[1].distance_km, 30);
  assert.equal(merged.legs[2].distance_km, 95);
  assert.equal(merged.needsRecalcCount, 1);
  assert.equal(recomputeLegSummary(merged.legs).totalKm, 167);
});

test('supports 12+ stops and preserves global place_id & country fields', () => {
  const stops = Array.from({ length: 12 }, (_, i) => ({ id: `st-${i}`, name: `Custom Stop ${i + 1}` }));
  assert.equal(buildRoutePairs(stops, false).length, 11);
  assert.equal(buildRoutePairs(stops, true).length, 12);
  const globalStop = validateStopInput({ name: 'Burj Khalifa', lat: 25.1972, lng: 55.2744, country: 'United Arab Emirates', place_id: '123456' });
  assert.equal(globalStop.ok, true);
  assert.equal(globalStop.country, 'United Arab Emirates');
  assert.equal(globalStop.place_id, '123456');
});
