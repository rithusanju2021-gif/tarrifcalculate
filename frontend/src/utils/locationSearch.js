/** Pure, testable location search & deduplication utilities (v3.0). */
import { SOUTH_INDIA_DESTINATIONS } from '../data/destinations.js';

export function formatDestinationEntry(d) {
  const district = d.district || '';
  const state = d.state || '';
  const country = d.country || (d.source === 'NOMINATIM' ? '' : 'India');
  const fallbackDisplay = [d.name, district ? `${district} District` : '', state, country].filter(Boolean).join(', ');
  return {
    name: d.name,
    district,
    state,
    country,
    place_id: String(d.place_id || ''),
    category: d.category || 'Location',
    lat: d.lat,
    lng: d.lng,
    source: d.source || 'LOCAL_CATALOG',
    display_name: d.display_name || fallbackDisplay || d.name,
  };
}

export function deduplicateLocations(items = []) {
  const out = [];
  const seen = new Set();
  for (const raw of items) {
    if (!raw || !raw.name) continue;
    const key = `${String(raw.name).trim().toLowerCase()}|${String(raw.district || '').trim().toLowerCase()}|${String(raw.state || '').trim().toLowerCase()}|${String(raw.country || '').trim().toLowerCase()}`;
    if (seen.has(key)) continue;
    const nearDup = out.some(
      (existing) =>
        raw.lat != null &&
        raw.lng != null &&
        existing.lat != null &&
        existing.lng != null &&
        String(existing.name).trim().toLowerCase() === String(raw.name).trim().toLowerCase() &&
        Math.abs(Number(existing.lat) - Number(raw.lat)) < 0.01 &&
        Math.abs(Number(existing.lng) - Number(raw.lng)) < 0.01
    );
    if (nearDup) continue;
    seen.add(key);
    out.push(raw);
  }
  return out;
}

export function filterLocalDestinations(query, limit = 10, catalog = SOUTH_INDIA_DESTINATIONS) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) {
    return deduplicateLocations(catalog.slice(0, limit).map(formatDestinationEntry));
  }
  const prefix = [];
  const contains = [];
  for (const d of catalog) {
    const nameL = String(d.name || '').toLowerCase();
    const distL = String(d.district || '').toLowerCase();
    const stateL = String(d.state || '').toLowerCase();
    const catL = String(d.category || '').toLowerCase();
    const aliasesL = (d.aliases || []).map((a) => String(a).toLowerCase());
    const entry = formatDestinationEntry(d);

    if (nameL.startsWith(q) || aliasesL.some((a) => a.startsWith(q))) {
      prefix.push(entry);
    } else if (
      nameL.includes(q) ||
      distL.includes(q) ||
      stateL.includes(q) ||
      catL.includes(q) ||
      aliasesL.some((a) => a.includes(q))
    ) {
      contains.push(entry);
    }
  }
  return deduplicateLocations([...prefix, ...contains]).slice(0, limit);
}

export function validateCustomDestination({ name, lat, lng }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) {
    return { ok: false, error: 'Destination name is required.' };
  }
  const hasLat = lat !== '' && lat !== null && lat !== undefined;
  const hasLng = lng !== '' && lng !== null && lng !== undefined;

  if (hasLat !== hasLng) {
    return { ok: false, error: 'Enter both latitude and longitude, or leave both blank for manual KM entry.' };
  }
  if (!hasLat && !hasLng) {
    return { ok: true, lat: null, lng: null, name: cleanName };
  }
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!Number.isFinite(latNum) || Math.abs(latNum) > 90) {
    return { ok: false, error: 'Latitude must be a number between -90 and 90.' };
  }
  if (!Number.isFinite(lngNum) || Math.abs(lngNum) > 180) {
    return { ok: false, error: 'Longitude must be a number between -180 and 180.' };
  }
  return { ok: true, lat: latNum, lng: lngNum, name: cleanName };
}
