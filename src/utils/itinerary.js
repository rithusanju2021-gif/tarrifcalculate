/** Pure, testable itinerary manipulation helpers for One-Day & Multi-Day trips (v3.0). */

export function makeLegKey(fromStop, toStop) {
  return `${fromStop?.id || fromStop?.name}::${toStop?.id || toStop?.name}`;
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
