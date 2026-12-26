import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterLocalDestinations,
  deduplicateLocations,
  validateCustomDestination,
} from '../utils/locationSearch.js';

test('South India search handles aliases, districts, airports, stations & case-insensitivity', () => {
  assert.ok(filterLocalDestinations('pondicherry').some((r) => r.name.includes('Puducherry')));
  assert.ok(filterLocalDestinations('BANGALORE').some((r) => r.name.includes('Bengaluru')));
  assert.ok(filterLocalDestinations('chikmagalur').some((r) => r.name.includes('Chikkamagaluru')));
  assert.ok(filterLocalDestinations('sivaganga').some((r) => r.name.includes('Chettinad')));
  assert.ok(filterLocalDestinations('ixm').some((r) => r.category === 'Airport'));
  assert.ok(filterLocalDestinations('cmbt').some((r) => r.category === 'Bus Terminal'));
  assert.ok(filterLocalDestinations('kollam').some((r) => r.state === 'Kerala'));
  assert.ok(filterLocalDestinations('kurnool').some((r) => r.state === 'Andhra Pradesh'));
});

test('deduplicateLocations collapses duplicate name + district + proximity', () => {
  const items = [
    { name: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', lat: 9.9252, lng: 78.1198 },
    { name: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', lat: 9.9255, lng: 78.1199 },
    { name: 'Madurai', district: '', state: 'Tamil Nadu', lat: 9.9253, lng: 78.1200 },
  ];
  assert.equal(deduplicateLocations(items).length, 1);
});

test('validateCustomDestination requires matching coordinates or both blank', () => {
  assert.equal(validateCustomDestination({ name: '', lat: '', lng: '' }).ok, false);
  assert.equal(validateCustomDestination({ name: 'Temple', lat: 10.5, lng: '' }).ok, false);
  assert.equal(validateCustomDestination({ name: 'Temple', lat: 95, lng: 78 }).ok, false);
  assert.deepEqual(validateCustomDestination({ name: 'My Village', lat: '', lng: '' }), {
    ok: true,
    lat: null,
    lng: null,
    name: 'My Village',
  });
});
