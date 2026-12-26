import { create } from 'zustand';
import { TN_KERALA_DESTINATIONS } from '../data/destinations';
import { safeGetItem, safeSetItem } from '../services/storageService';
import { validateCustomDestination } from '../utils/locationSearch';

const STORAGE_KEY = 'rtt_custom_destinations_v1';

function makeDestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `cdest-${crypto.randomUUID()}`;
  }
  return `cdest-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function loadCustomDestinations() {
  try {
    const raw = safeGetItem('local', STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((d) => d && String(d.name || '').trim())
          .map((d) => ({
            id: String(d.id || makeDestId()),
            name: String(d.name).trim(),
            district: String(d.district || '').trim(),
            state: String(d.state || 'Custom').trim() || 'Custom',
            category: String(d.category || 'Custom').trim() || 'Custom',
            lat: d.lat === null || d.lat === undefined || d.lat === '' ? null : Number(d.lat),
            lng: d.lng === null || d.lng === undefined || d.lng === '' ? null : Number(d.lng),
            isCustom: true,
            source: 'CUSTOM',
          }));
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  return [];
}

function saveCustomDestinations(list) {
  safeSetItem('local', STORAGE_KEY, JSON.stringify(list));
}

export const PREDEFINED_DESTINATIONS = TN_KERALA_DESTINATIONS.map((d, idx) => ({
  ...d,
  id: `pre-${idx}-${d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
  isCustom: false,
  source: 'LOCAL_CATALOG',
}));

export const useDestinationStore = create((set, get) => {
  const initialCustom = loadCustomDestinations();

  return {
    customDestinations: initialCustom,

    getAllDestinations: () => {
      const custom = get().customDestinations;
      return [...PREDEFINED_DESTINATIONS, ...custom];
    },

    addCustomDestination: ({ name, state = 'Tamil Nadu', district = '', lat = '', lng = '' }) => {
      const check = validateCustomDestination({ name, lat, lng });
      if (!check.ok) return check;
      const exists = get()
        .getAllDestinations()
        .some(
          (d) =>
            d.name.trim().toLowerCase() === check.name.toLowerCase() &&
            String(d.state || '').trim().toLowerCase() === String(state || 'Custom').trim().toLowerCase()
        );
      if (exists) {
        return { ok: false, error: `"${check.name}" already exists in ${state || 'Custom'}.` };
      }
      const item = {
        id: makeDestId(),
        name: check.name,
        district: String(district || '').trim(),
        state: String(state || 'Custom').trim() || 'Custom',
        category: 'Custom',
        lat: check.lat,
        lng: check.lng,
        isCustom: true,
        source: 'CUSTOM',
      };
      const next = [...get().customDestinations, item];
      saveCustomDestinations(next);
      set({ customDestinations: next });
      return { ok: true, destination: item };
    },

    updateCustomDestination: (id, { name, state = 'Tamil Nadu', district = '', lat = '', lng = '' }) => {
      const check = validateCustomDestination({ name, lat, lng });
      if (!check.ok) return check;
      const next = get().customDestinations.map((d) =>
        d.id === id
          ? {
              ...d,
              name: check.name,
              district: String(district || '').trim(),
              state: String(state || 'Custom').trim() || 'Custom',
              lat: check.lat,
              lng: check.lng,
            }
          : d
      );
      saveCustomDestinations(next);
      set({ customDestinations: next });
      return { ok: true };
    },

    deleteCustomDestination: (id) => {
      const next = get().customDestinations.filter((d) => d.id !== id);
      saveCustomDestinations(next);
      set({ customDestinations: next });
    },

    replaceCustomDestinations: (list) => {
      if (!Array.isArray(list)) return;
      const sanitized = list
        .filter((d) => d && String(d.name || '').trim())
        .map((d) => ({
          id: String(d.id || makeDestId()),
          name: String(d.name).trim(),
          district: String(d.district || '').trim(),
          state: String(d.state || 'Custom').trim() || 'Custom',
          category: 'Custom',
          lat: d.lat === null || d.lat === undefined || d.lat === '' ? null : Number(d.lat),
          lng: d.lng === null || d.lng === undefined || d.lng === '' ? null : Number(d.lng),
          isCustom: true,
          source: 'CUSTOM',
        }));
      saveCustomDestinations(sanitized);
      set({ customDestinations: sanitized });
    },

    clearCustomDestinations: () => {
      saveCustomDestinations([]);
      set({ customDestinations: [] });
    },
  };
});

/**
 * Filter combined TN/KL + custom destinations and return them grouped by state label.
 */
export function groupDestinationsByState(destinations = [], query = '', limitPerGroup = 100) {
  const q = String(query || '').trim().toLowerCase();
  const filtered = q
    ? destinations.filter((d) => {
        const nameL = String(d.name || '').toLowerCase();
        const distL = String(d.district || '').toLowerCase();
        const stateL = String(d.state || '').toLowerCase();
        const catL = String(d.category || '').toLowerCase();
        const aliasesL = (d.aliases || []).map((a) => String(a).toLowerCase());
        return (
          nameL.includes(q) ||
          distL.includes(q) ||
          stateL.includes(q) ||
          catL.includes(q) ||
          aliasesL.some((a) => a.includes(q))
        );
      })
    : destinations;

  const groupsMap = new Map();
  const stateOrder = ['Tamil Nadu', 'Kerala', 'Andhra Pradesh (Interstate)', 'Custom'];
  const getGroupKey = (d) => (d.isCustom ? `Custom (${d.state || 'Other'})` : d.state || 'Other');

  filtered.forEach((d) => {
    const key = getGroupKey(d);
    if (!groupsMap.has(key)) groupsMap.set(key, []);
    const arr = groupsMap.get(key);
    if (arr.length < limitPerGroup) arr.push(d);
  });

  const keys = [...groupsMap.keys()].sort((a, b) => {
    const ai = stateOrder.indexOf(a);
    const bi = stateOrder.indexOf(b);
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1;
    if (bi !== -1) return 1;
    return a.localeCompare(b);
  });

  return keys.map((state) => ({
    state,
    items: groupsMap.get(state),
  }));
}
