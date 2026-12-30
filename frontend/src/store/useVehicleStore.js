import { create } from 'zustand';
import { safeGetItem, safeSetItem } from '../services/storageService';
import { SUPPORTED_METHODS } from './pricingEngine';

const STORAGE_KEY = 'rtt_vehicles_v4';

/**
 * Exact predefined vehicle names list — NO seating capacity displayed,
 * and NO invented rates preloaded. Admins may configure vehicle-specific tariffs
 * in the Vehicles page or explicitly load existing backend catalog defaults.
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

export const EMPTY_VEHICLE_TARIFF = {
  local_tariff_method: null,
  local_rent: null,
  local_included_km: null,
  local_extra_km_rate: null,
  local_fuel_cost_per_km: null,
  local_km_rate: null,
  local_driver_bata: null,
  day_rent: null,
  included_km: null,
  extra_km_rate: null,
  km_rate: null,
  min_km_per_day: null,
  fuel_cost_per_km: null,
  driver_bata: null,
  one_day_driver_bata: null,
  multi_day_driver_bata: null,
  min_billing_days: 1,
  one_day_tariff_method: 'legacy_fuel',
  multi_day_tariff_method: 'legacy_fuel',
  notes: '',
};

function stripCapacityLabel(raw) {
  return String(raw || '')
    .replace(/\s*\(\s*\d+\s*-?\s*seat(?:er|s)?\s*\)\s*/gi, ' ')
    .replace(/\s+\d+\s*-?\s*seat(?:er|s)?\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function nullableNonNeg(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function makeVehicleId(prefix = 'veh') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeTariff(raw = {}) {
  const t = raw || {};
  return {
    local_tariff_method: SUPPORTED_METHODS.includes(t.local_tariff_method)
      ? t.local_tariff_method
      : null,
    local_rent: nullableNonNeg(t.local_rent),
    local_included_km: nullableNonNeg(t.local_included_km),
    local_extra_km_rate: nullableNonNeg(t.local_extra_km_rate),
    local_fuel_cost_per_km: nullableNonNeg(t.local_fuel_cost_per_km),
    local_km_rate: nullableNonNeg(t.local_km_rate),
    local_driver_bata: nullableNonNeg(t.local_driver_bata),
    day_rent: nullableNonNeg(t.day_rent),
    included_km: nullableNonNeg(t.included_km),
    extra_km_rate: nullableNonNeg(t.extra_km_rate),
    km_rate: nullableNonNeg(t.km_rate),
    min_km_per_day: nullableNonNeg(t.min_km_per_day),
    fuel_cost_per_km: nullableNonNeg(t.fuel_cost_per_km),
    driver_bata: nullableNonNeg(t.driver_bata),
    one_day_driver_bata: nullableNonNeg(t.one_day_driver_bata),
    multi_day_driver_bata: nullableNonNeg(t.multi_day_driver_bata),
    min_billing_days: Math.max(1, parseInt(t.min_billing_days, 10) || 1),
    one_day_tariff_method: SUPPORTED_METHODS.includes(t.one_day_tariff_method)
      ? t.one_day_tariff_method
      : 'legacy_fuel',
    multi_day_tariff_method: SUPPORTED_METHODS.includes(t.multi_day_tariff_method)
      ? t.multi_day_tariff_method
      : 'legacy_fuel',
    notes: String(t.notes || '').trim(),
  };
}

function normalizeVehicle(v, idx = 0) {
  const cleanName = stripCapacityLabel(v?.name) || 'Custom Vehicle';
  return {
    id: String(v?.id || `veh-${idx}-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`),
    name: cleanName,
    is_active: v?.is_active !== false,
    is_predefined: Boolean(v?.is_predefined),
    tariff: normalizeTariff(v?.tariff || {}),
  };
}

export function buildPredefinedVehicles() {
  return PREDEFINED_VEHICLE_NAMES.map((name, idx) => ({
    id: `pre-veh-${idx}`,
    name,
    is_active: true,
    is_predefined: true,
    tariff: { ...EMPTY_VEHICLE_TARIFF },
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

    findVehicleByName: (name) => {
      const needle = String(name || '').trim().toLowerCase();
      if (!needle) return null;
      return get().vehicles.find((v) => v.name.trim().toLowerCase() === needle) || null;
    },

    addVehicle: (data) => {
      const obj = typeof data === 'string' ? { name: data } : data || {};
      const name = stripCapacityLabel(obj.name);
      if (!name) return null;
      const newVehicle = {
        id: makeVehicleId(),
        name,
        is_active: true,
        is_predefined: false,
        tariff: normalizeTariff(obj.tariff || {}),
      };
      const next = [...get().vehicles, newVehicle];
      saveVehicles(next);
      set({ vehicles: next, selectedVehicleId: newVehicle.id });
      return newVehicle;
    },

    updateVehicle: (id, updated) => {
      const obj = typeof updated === 'string' ? { name: updated } : updated || {};
      const next = get().vehicles.map((v) => {
        if (String(v.id) !== String(id)) return v;
        const name = obj.name !== undefined ? stripCapacityLabel(obj.name) || v.name : v.name;
        const tariff = obj.tariff ? normalizeTariff({ ...v.tariff, ...obj.tariff }) : v.tariff;
        return { ...v, name, tariff };
      });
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

    // Explicitly apply backend /api/vehicles/defaults catalog rates (never runs silently!)
    mergeBackendCatalogDefaults: (catalogList = []) => {
      if (!Array.isArray(catalogList) || !catalogList.length) return 0;
      let matched = 0;
      const curr = [...get().vehicles];
      for (const item of catalogList) {
        const cleanName = stripCapacityLabel(item?.name);
        if (!cleanName) continue;
        const idx = curr.findIndex((v) => v.name.toLowerCase() === cleanName.toLowerCase());
        const t = item?.tariff || {};
        const importedTariff = normalizeTariff({
          local_rent: t.day_rent ?? null,
          local_included_km: t.included_km ?? null,
          local_extra_km_rate: t.extra_km_rate ?? null,
          day_rent: t.day_rent ?? null,
          included_km: t.included_km ?? null,
          extra_km_rate: t.extra_km_rate ?? null,
          km_rate: t.km_rate ?? null,
          min_km_per_day: t.min_km_per_day ?? null,
          fuel_cost_per_km: t.fuel_cost_per_km ?? null,
          driver_bata: t.driver_bata ?? null,
          min_billing_days: t.min_billing_days ?? 1,
          one_day_tariff_method: t.one_day_tariff_method || 'day_rent',
          multi_day_tariff_method: t.multi_day_tariff_method || 'per_km',
          notes: t.notes || '',
        });
        if (idx !== -1) {
          curr[idx] = { ...curr[idx], tariff: importedTariff };
          matched += 1;
        } else {
          curr.push({
            id: makeVehicleId('cat'),
            name: cleanName,
            is_active: true,
            is_predefined: false,
            tariff: importedTariff,
          });
          matched += 1;
        }
      }
      saveVehicles(curr);
      set({ vehicles: curr });
      return matched;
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
