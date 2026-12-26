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
