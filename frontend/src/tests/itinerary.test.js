import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeLegKey,
  reorderArray,
  renumberDays,
  buildRoutePairs,
  computeOverallRouteStatus,
  cloneDayWithFreshIds,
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
