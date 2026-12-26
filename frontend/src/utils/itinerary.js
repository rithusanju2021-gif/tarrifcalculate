/** Pure, testable itinerary manipulation helpers for One-Day & Multi-Day trips (v3.4). */

import { hasValidCoordinates } from './validators.js';

export function makeLegKey(fromStop, toStop) {
  return `${fromStop?.id || fromStop?.name}::${toStop?.id || toStop?.name}`;
}

export function validateStopInput(location) {
  const name = String(location?.name || location?.display_name || '').trim();
  if (!name) return { ok: false, error: 'Location name cannot be empty.' };
  const hasRawLat = location?.lat !== null && location?.lat !== undefined && String(location.lat).trim() !== '';
  const hasRawLng = location?.lng !== null && location?.lng !== undefined && String(location.lng).trim() !== '';
  if (hasRawLat !== hasRawLng) {
    return { ok: false, error: 'Both latitude and longitude must be provided together.' };
  }
  let lat = null;
  let lng = null;
  if (hasRawLat && hasRawLng) {
    if (!hasValidCoordinates(location)) {
      return { ok: false, error: 'Selected location has invalid coordinates.' };
    }
    lat = Number(location.lat);
    lng = Number(location.lng);
  }
  return {
    ok: true,
    name,
    district: location?.district || '',
    state: location?.state || '',
    lat,
    lng,
  };
}

export function pruneOverridesForStop(manualOverrides = {}, stopId) {
  if (!stopId || !manualOverrides) return { ...(manualOverrides || {}) };
  const next = {};
  Object.entries(manualOverrides).forEach(([key, val]) => {
    const [a, b] = key.split('::');
    if (a !== stopId && b !== stopId) next[key] = val;
  });
  return next;
}

/**
 * Merges freshly calculated route legs with prior valid road distances so a
 * transient OSRM failure never wipes previously valid LIVE/CACHED leg distances.
 * MANUAL legs are intentionally NOT resurrected (if a manual override exists,
 * the caller already emits it as success:true; if deleted, it must stay deleted).
 */
export function mergeLegsPreservingValid(prevLegs = [], nextLegs = []) {
  const prevByKey = new Map();
  for (const leg of prevLegs || []) {
    if (
      leg &&
      leg.success &&
      Number(leg.distance_km) > 0 &&
      (leg.source === 'LIVE' || leg.source === 'CACHED') &&
      leg.leg_key
    ) {
      prevByKey.set(leg.leg_key, leg);
    }
  }

  let preservedCount = 0;
  let failedCount = 0;

  const legs = (nextLegs || []).map((leg) => {
    if (leg?.success) return { ...leg, preserved_from_error: false, refresh_error: '' };
    const prev = leg?.leg_key ? prevByKey.get(leg.leg_key) : null;
    const sameEndpoints =
      prev &&
      String(prev.from || '').trim().toLowerCase() === String(leg?.from || '').trim().toLowerCase() &&
      String(prev.to || '').trim().toLowerCase() === String(leg?.to || '').trim().toLowerCase();
    if (sameEndpoints) {
      preservedCount += 1;
      return {
        ...prev,
        leg_index: leg.leg_index ?? prev.leg_index,
        preserved_from_error: true,
        refresh_error: leg.error || 'Refresh failed — preserved previous valid distance.',
      };
    }
    failedCount += 1;
    return leg;
  });

  const totalKm = Math.round(
    legs.reduce((sum, l) => sum + (l?.success ? Number(l.distance_km) || 0 : 0), 0) * 100
  ) / 100;
  const totalDurationMin = Math.round(
    legs.reduce((sum, l) => sum + (l?.success ? Number(l.duration_min) || 0 : 0), 0) * 10
  ) / 10;
  const autoTotalKm = Math.round(
    legs
      .filter((l) => l?.success && (l.source === 'LIVE' || l.source === 'CACHED'))
      .reduce((sum, l) => sum + (Number(l.distance_km) || 0), 0) * 100
  ) / 100;

  return {
    legs,
    totalKm,
    totalDurationMin,
    autoTotalKm,
    routeSource: computeOverallRouteStatus(legs),
    failedCount,
    preservedCount,
    hasRoutingError: failedCount > 0 || preservedCount > 0,
  };
}

export function reorderArray(list, fromIndex, toIndex) {
  if (!Array.isArray(list)) return [];
  if (fromIndex < 0 || toIndex < 0 || fromIndex >= list.length || toIndex >= list.length || fromIndex === toIndex) {
    return list;
  }
  const copy = Array.from(list);
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function renumberDays(days = []) {
  return days.map((d, idx) => ({ ...d, day_number: idx + 1 }));
}

export function buildRoutePairs(stops = [], includeReturn = false) {
  const pairs = [];
  for (let i = 0; i < stops.length - 1; i += 1) {
    pairs.push({ from: stops[i], to: stops[i + 1], legIndex: i });
  }
  if (includeReturn && stops.length >= 2) {
    pairs.push({ from: stops[stops.length - 1], to: stops[0], legIndex: stops.length - 1 });
  }
  return pairs;
}

export function computeOverallRouteStatus(legs = []) {
  if (!legs.length) return '';
  const failed = legs.filter((l) => !l.success).length;
  if (failed === legs.length) return 'UNAVAILABLE';
  if (failed > 0) return 'PARTIAL';
  const sources = new Set(legs.map((l) => l.source));
  if (sources.size === 1) return [...sources][0];
  return 'MIXED';
}

export function cloneDayWithFreshIds(src, stamp = Date.now()) {
  const stopIdMap = {};
  const clonedStops = (src.stops || []).map((st, sIdx) => {
    const newId = `cp-${stamp}-${sIdx}`;
    stopIdMap[st.id] = newId;
    return { ...st, id: newId };
  });
  const clonedOverrides = {};
  Object.entries(src.manualOverrides || {}).forEach(([key, val]) => {
    const [a, b] = key.split('::');
    const newKey = `${stopIdMap[a] || a}::${stopIdMap[b] || b}`;
    clonedOverrides[newKey] = val;
  });
  return {
    ...src,
    id: `day-${stamp}-${Math.random().toString(36).slice(2, 5)}`,
    title: `${src.title} (Copy)`,
    stops: clonedStops,
    manualOverrides: clonedOverrides,
    legs: (src.legs || []).map((leg) => {
      const [a, b] = (leg.leg_key || '').split('::');
      return { ...leg, leg_key: `${stopIdMap[a] || a}::${stopIdMap[b] || b}` };
    }),
    tariffOverrides: src.tariffOverrides ? { ...src.tariffOverrides } : null,
  };
}
