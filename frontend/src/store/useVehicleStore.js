import { create } from 'zustand';
import { safeGetItem, safeSetItem } from '../services/storageService';

const STORAGE_KEY = 'rtt_vehicles_v4';

/**
 * Exact predefined vehicle names list — NO seating capacity, NO rates,
 * NO included KM, NO driver batta, and NO fuel rates preloaded.
 */
export const PREDEFINED_VEHICLE_NAMES = [
  'Swift Dzire',
  'Toyota Etios',
  'Maruti Ertiga',
  'Toyota Innova',
  'Toyota Innova Crysta',
  'Toyota Innova Hycross',
  'Tempo Traveller',
  'Force Urbania',
  'Mini Bus',
  'Bus',
  'Other / Custom Vehicle',
];

function stripCapacityLabel(raw) {
  return String(raw || '')
    .replace(/\s*\(\s*\d+\s*-?\s*seat(?:er|s)?\s*\)\s*/gi, ' ')
    .replace(/\s+\d+\s*-?\s*seat(?:er|s)?\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeVehicleId(prefix = 'veh') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeVehicle(v, idx = 0) {
  const cleanName = stripCapacityLabel(v?.name) || 'Custom Vehicle';
  return {
    id: String(v?.id || `veh-${idx}-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`),
    name: cleanName,
    is_active: v?.is_active !== false,
    is_predefined: Boolean(v?.is_predefined),
  };
}

export function buildPredefinedVehicles() {
  return PREDEFINED_VEHICLE_NAMES.map((name, idx) => ({
    id: `pre-veh-${idx}`,
    name,
    is_active: true,
    is_predefined: true,
  }));
}

function loadVehicles() {
  try {
    const raw = safeGetItem('local', STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map(normalizeVehicle);
      }
    }
  } catch {
    // ignore parse errors
  }
  return buildPredefinedVehicles();
}

function saveVehicles(list) {
  safeSetItem('local', STORAGE_KEY, JSON.stringify(list));
}

export const useVehicleStore = create((set, get) => {
  const initial = loadVehicles();

  return {
    vehicles: initial,
    selectedVehicleId: '',

    selectVehicle: (id) => set({ selectedVehicleId: String(id || '') }),

    getSelectedVehicle: () => {
      const { vehicles, selectedVehicleId } = get();
      if (!selectedVehicleId) return null;
      return vehicles.find((v) => String(v.id) === String(selectedVehicleId) && v.is_active) || null;
    },

    addVehicle: (data) => {
      const name = stripCapacityLabel(typeof data === 'string' ? data : data?.name);
      if (!name) return null;
      const newVehicle = {
        id: makeVehicleId(),
        name,
        is_active: true,
        is_predefined: false,
      };
      const next = [...get().vehicles, newVehicle];
      saveVehicles(next);
      set({ vehicles: next, selectedVehicleId: newVehicle.id });
      return newVehicle;
    },

    updateVehicle: (id, updated) => {
      const name = stripCapacityLabel(typeof updated === 'string' ? updated : updated?.name);
      if (!name) return;
      const next = get().vehicles.map((v) =>
        String(v.id) === String(id) ? { ...v, name } : v
      );
      saveVehicles(next);
      set({ vehicles: next });
    },

    toggleVehicleActive: (id) => {
      const next = get().vehicles.map((v) =>
        String(v.id) === String(id) ? { ...v, is_active: !v.is_active } : v
      );
      saveVehicles(next);
      const currSelected = get().selectedVehicleId;
      const stillValid = next.some((v) => String(v.id) === String(currSelected) && v.is_active);
      set({
        vehicles: next,
        selectedVehicleId: stillValid ? currSelected : '',
      });
    },

    deleteVehicle: (id) => {
      const next = get().vehicles.filter((v) => String(v.id) !== String(id));
      saveVehicles(next);
      const currSelected = get().selectedVehicleId;
      set({
        vehicles: next,
        selectedVehicleId: String(currSelected) === String(id) ? '' : currSelected,
      });
    },

    replaceVehicles: (list) => {
      if (!Array.isArray(list)) return;
      const normalized = list.map(normalizeVehicle);
      saveVehicles(normalized);
      set({ vehicles: normalized, selectedVehicleId: '' });
    },

    resetPredefinedVehicles: () => {
      const preset = buildPredefinedVehicles();
      saveVehicles(preset);
      set({ vehicles: preset, selectedVehicleId: '' });
    },
  };
});
