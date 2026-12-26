import { create } from 'zustand';
import { safeGetItem, safeSetItem } from '../services/storageService';
import { SUPPORTED_METHODS, normalizeToTwoMethods } from './pricingEngine';

const STORAGE_KEY = 'rtt_vehicles_v3';

function parseNonNegOr(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function normalizeVehicle(v) {
  const t = v.tariff || {};
  const extraRate = parseNonNegOr(t.extra_km_rate ?? t.km_rate ?? v.extra_km_rate, 0);
  const includedKm = parseNonNegOr(t.included_km ?? v.included_km, 0);
  const oneDayMethod = SUPPORTED_METHODS.includes(t.one_day_tariff_method)
    ? normalizeToTwoMethods(t.one_day_tariff_method)
    : 'km_wise';
  const multiDayMethod = SUPPORTED_METHODS.includes(t.multi_day_tariff_method)
    ? normalizeToTwoMethods(t.multi_day_tariff_method)
    : 'day_rent';

  return {
    id: String(v.id || `veh-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    name: String(v.name || 'Custom Vehicle').trim(),
    vehicle_type: String(v.vehicle_type || '').trim(),
    seating_capacity: Math.max(1, parseInt(v.seating_capacity, 10) || 1),
    is_active: v.is_active !== false,
    tariff: {
      day_rent: parseNonNegOr(t.day_rent ?? v.day_rent, 0),
      included_km: includedKm,
      included_km_scope: t.included_km_scope === 'per_trip' ? 'per_trip' : 'per_day',
      extra_km_rate: extraRate,
      km_rate: parseNonNegOr(t.km_rate ?? extraRate ?? v.km_rate, 0),
      one_way_km_rate:
        t.one_way_km_rate === null || t.one_way_km_rate === undefined || t.one_way_km_rate === ''
          ? null
          : parseNonNegOr(t.one_way_km_rate, null),
      round_trip_km_rate:
        t.round_trip_km_rate === null || t.round_trip_km_rate === undefined || t.round_trip_km_rate === ''
          ? null
          : parseNonNegOr(t.round_trip_km_rate, null),
      min_km_per_day: parseNonNegOr(t.min_km_per_day ?? t.included_km ?? v.min_km_per_day, 0),
      fuel_cost_per_km: parseNonNegOr(t.fuel_cost_per_km ?? v.fuel_cost_per_km, 0),
      driver_bata: parseNonNegOr(t.driver_bata ?? v.driver_bata, 0),
      night_charge: parseNonNegOr(t.night_charge ?? v.night_charge, 0),
      discount: parseNonNegOr(t.discount ?? v.discount, 0),
      custom_base_fee: parseNonNegOr(t.custom_base_fee ?? v.custom_base_fee, 0),
      min_billing_days: Math.max(1, parseInt(t.min_billing_days ?? v.min_billing_days ?? 1, 10) || 1),
      one_day_tariff_method: oneDayMethod,
      multi_day_tariff_method: multiDayMethod,
      notes: String(t.notes || '').trim(),
    },
  };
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
  // 100% user-driven: start with zero predefined vehicles or fixed tariff assumptions.
  return [];
}

function saveVehicles(list) {
  safeSetItem('local', STORAGE_KEY, JSON.stringify(list));
}

export const useVehicleStore = create((set, get) => {
  const initial = loadVehicles();

  return {
    vehicles: initial,
    selectedVehicleId: initial.find((v) => v.is_active)?.id || initial[0]?.id || '',

    selectVehicle: (id) => set({ selectedVehicleId: String(id || '') }),

    getSelectedVehicle: () => {
      const { vehicles, selectedVehicleId } = get();
      if (!selectedVehicleId) return null;
      return vehicles.find((v) => String(v.id) === String(selectedVehicleId) && v.is_active) || null;
    },

    addVehicle: (data) => {
      const newVehicle = normalizeVehicle({
        ...data,
        id: `veh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        is_active: true,
        tariff: data.tariff || data,
      });
      const next = [...get().vehicles, newVehicle];
      saveVehicles(next);
      set({ vehicles: next, selectedVehicleId: newVehicle.id });
      return newVehicle;
    },

    updateVehicle: (id, updated) => {
      const next = get().vehicles.map((v) =>
        String(v.id) === String(id)
          ? normalizeVehicle({
              ...v,
              ...updated,
              id: v.id,
              tariff: { ...v.tariff, ...(updated.tariff || {}) },
            })
          : v
      );
      saveVehicles(next);
      set({ vehicles: next });
    },

    duplicateVehicle: (id) => {
      const src = get().vehicles.find((v) => String(v.id) === String(id));
      if (!src) return null;
      const copy = normalizeVehicle({
        ...src,
        id: `veh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${src.name} (Copy)`,
        tariff: { ...src.tariff },
      });
      const next = [...get().vehicles, copy];
      saveVehicles(next);
      set({ vehicles: next, selectedVehicleId: copy.id });
      return copy;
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
      set({
        vehicles: normalized,
        selectedVehicleId: normalized.find((v) => v.is_active)?.id || '',
      });
    },

    clearVehicles: () => {
      saveVehicles([]);
      set({ vehicles: [], selectedVehicleId: '' });
    },
  };
});
