import { create } from 'zustand';
import apiClient from '../services/apiClient';
import { safeGetItem, safeSetItem } from '../services/storageService';

const STORAGE_KEY = 'rtt_vehicles_v2';

export const DEFAULT_VEHICLES = [
  {
    id: 'swift-dzire',
    name: 'Swift Dzire',
    vehicle_type: 'Sedan',
    seating_capacity: 4,
    is_active: true,
    tariff: {
      day_rent: 2200,
      included_km: 250,
      extra_km_rate: 13,
      km_rate: 13,
      min_km_per_day: 250,
      fuel_cost_per_km: 11,
      driver_bata: 400,
      min_billing_days: 1,
      one_day_tariff_method: 'day_rent_fuel',
      multi_day_tariff_method: 'km_wise',
      notes: 'Comfortable 4-passenger AC sedan for family & temple trips',
    },
  },
  {
    id: 'toyota-etios',
    name: 'Toyota Etios',
    vehicle_type: 'Sedan',
    seating_capacity: 4,
    is_active: true,
    tariff: {
      day_rent: 2400,
      included_km: 250,
      extra_km_rate: 14,
      km_rate: 14,
      min_km_per_day: 250,
      fuel_cost_per_km: 12,
      driver_bata: 400,
      min_billing_days: 1,
      one_day_tariff_method: 'day_rent_fuel',
      multi_day_tariff_method: 'km_wise',
      notes: 'Spacious sedan with generous boot space for luggage',
    },
  },
  {
    id: 'maruti-ertiga',
    name: 'Maruti Ertiga',
    vehicle_type: 'SUV / MUV',
    seating_capacity: 6,
    is_active: true,
    tariff: {
      day_rent: 3000,
      included_km: 250,
      extra_km_rate: 16,
      km_rate: 16,
      min_km_per_day: 250,
      fuel_cost_per_km: 14,
      driver_bata: 500,
      min_billing_days: 1,
      one_day_tariff_method: 'day_rent_fuel',
      multi_day_tariff_method: 'km_wise',
      notes: 'Ideal for 5–6 family members with moderate luggage',
    },
  },
  {
    id: 'toyota-innova',
    name: 'Toyota Innova',
    vehicle_type: 'SUV',
    seating_capacity: 7,
    is_active: true,
    tariff: {
      day_rent: 3800,
      included_km: 300,
      extra_km_rate: 19,
      km_rate: 19,
      min_km_per_day: 300,
      fuel_cost_per_km: 16,
      driver_bata: 500,
      min_billing_days: 1,
      one_day_tariff_method: 'day_rent_fuel',
      multi_day_tariff_method: 'km_wise',
      notes: 'Reliable long-distance South India touring vehicle',
    },
  },
  {
    id: 'innova-crysta',
    name: 'Innova Crysta',
    vehicle_type: 'Luxury SUV',
    seating_capacity: 7,
    is_active: true,
    tariff: {
      day_rent: 4500,
      included_km: 300,
      extra_km_rate: 22,
      km_rate: 22,
      min_km_per_day: 300,
      fuel_cost_per_km: 18,
      driver_bata: 600,
      min_billing_days: 1,
      one_day_tariff_method: 'day_rent_fuel',
      multi_day_tariff_method: 'km_wise',
      notes: 'Premium captain-seat SUV for executives & family tours',
    },
  },
  {
    id: 'tempo-traveller-12',
    name: 'Tempo Traveller (12-Seater)',
    vehicle_type: 'Van',
    seating_capacity: 12,
    is_active: true,
    tariff: {
      day_rent: 5500,
      included_km: 300,
      extra_km_rate: 26,
      km_rate: 26,
      min_km_per_day: 300,
      fuel_cost_per_km: 22,
      driver_bata: 700,
      min_billing_days: 1,
      one_day_tariff_method: 'day_rent_fuel',
      multi_day_tariff_method: 'km_wise',
      notes: 'Push-back AC van for group tours & pilgrimages',
    },
  },
  {
    id: 'tempo-traveller-17',
    name: 'Tempo Traveller (17-Seater)',
    vehicle_type: 'Minibus',
    seating_capacity: 17,
    is_active: true,
    tariff: {
      day_rent: 6500,
      included_km: 300,
      extra_km_rate: 30,
      km_rate: 30,
      min_km_per_day: 300,
      fuel_cost_per_km: 25,
      driver_bata: 800,
      min_billing_days: 1,
      one_day_tariff_method: 'day_rent_fuel',
      multi_day_tariff_method: 'km_wise',
      notes: 'Spacious group touring package vehicle',
    },
  },
  {
    id: 'force-urbania',
    name: 'Force Urbania',
    vehicle_type: 'Luxury Van',
    seating_capacity: 12,
    is_active: true,
    tariff: {
      day_rent: 7500,
      included_km: 300,
      extra_km_rate: 34,
      km_rate: 34,
      min_km_per_day: 300,
      fuel_cost_per_km: 28,
      driver_bata: 900,
      min_billing_days: 1,
      one_day_tariff_method: 'day_rent_fuel',
      multi_day_tariff_method: 'km_wise',
      notes: 'Ultra-luxury panoramic touring van',
    },
  },
];

function parseNonNegOr(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

import { SUPPORTED_METHODS } from './pricingEngine';

function normalizeVehicle(v) {
  const t = v.tariff || {};
  const extraRate = parseNonNegOr(t.extra_km_rate ?? t.km_rate ?? v.extra_km_rate, 0);
  const includedKm = parseNonNegOr(t.included_km ?? v.included_km, 250);
  return {
    id: String(v.id || `veh-${Date.now()}`),
    name: String(v.name || 'Unnamed Vehicle').trim(),
    vehicle_type: String(v.vehicle_type || 'Sedan').trim(),
    seating_capacity: Math.max(1, parseInt(v.seating_capacity, 10) || 4),
    is_active: v.is_active !== false,
    tariff: {
      day_rent: parseNonNegOr(t.day_rent ?? v.day_rent, 0),
      included_km: includedKm,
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
      min_km_per_day: parseNonNegOr(t.min_km_per_day ?? t.included_km ?? v.min_km_per_day, 250),
      fuel_cost_per_km: parseNonNegOr(t.fuel_cost_per_km ?? v.fuel_cost_per_km, 0),
      driver_bata: parseNonNegOr(t.driver_bata ?? v.driver_bata, 0),
      night_charge: parseNonNegOr(t.night_charge ?? v.night_charge, 0),
      discount: parseNonNegOr(t.discount ?? v.discount, 0),
      custom_base_fee: parseNonNegOr(t.custom_base_fee ?? v.custom_base_fee, 0),
      min_billing_days: Math.max(1, parseInt(t.min_billing_days ?? v.min_billing_days ?? 1, 10) || 1),
      one_day_tariff_method: SUPPORTED_METHODS.includes(t.one_day_tariff_method)
        ? t.one_day_tariff_method
        : 'day_rent_fuel',
      multi_day_tariff_method: SUPPORTED_METHODS.includes(t.multi_day_tariff_method)
        ? t.multi_day_tariff_method
        : 'km_wise',
      notes: String(t.notes || '').trim(),
    },
  };
}

function loadVehicles() {
  try {
    const raw = safeGetItem('local', STORAGE_KEY) || safeGetItem('local', 'rtt_vehicles');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(normalizeVehicle);
      }
    }
  } catch {
    // ignore parse errors
  }
  return DEFAULT_VEHICLES;
}

function saveVehicles(list) {
  safeSetItem('local', STORAGE_KEY, JSON.stringify(list));
}

export const useVehicleStore = create((set, get) => {
  const initial = loadVehicles();
  const defaultSelected = initial.find((v) => v.id === 'innova-crysta')?.id || initial[0]?.id || '';

  return {
    vehicles: initial,
    selectedVehicleId: defaultSelected,

    selectVehicle: (id) => set({ selectedVehicleId: String(id) }),

    getSelectedVehicle: () => {
      const { vehicles, selectedVehicleId } = get();
      return (
        vehicles.find((v) => String(v.id) === String(selectedVehicleId) && v.is_active) ||
        vehicles.find((v) => v.is_active) ||
        vehicles[0] ||
        null
      );
    },

    addVehicle: (data) => {
      const newVehicle = normalizeVehicle({
        ...data,
        id: `veh-${Date.now()}`,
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
        id: `veh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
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
      set({ vehicles: next });
    },

    deleteVehicle: (id) => {
      const next = get().vehicles.filter((v) => String(v.id) !== String(id));
      saveVehicles(next);
      const currSelected = get().selectedVehicleId;
      const nextSelected =
        String(currSelected) === String(id) ? (next.find((v) => v.is_active)?.id || next[0]?.id || '') : currSelected;
      set({ vehicles: next, selectedVehicleId: nextSelected });
    },

    replaceVehicles: (list) => {
      if (!Array.isArray(list) || list.length === 0) return;
      const normalized = list.map(normalizeVehicle);
      saveVehicles(normalized);
      set({ vehicles: normalized, selectedVehicleId: normalized[0].id });
    },

    resetDefaultVehicles: async () => {
      let catalog = DEFAULT_VEHICLES;
      try {
        const res = await apiClient.get('/vehicles/defaults', { timeout: 5000 });
        if (Array.isArray(res.data?.vehicles) && res.data.vehicles.length > 0) {
          catalog = res.data.vehicles.map(normalizeVehicle);
        }
      } catch {
        // use built-in defaults
      }
      saveVehicles(catalog);
      set({
        vehicles: catalog,
        selectedVehicleId: catalog.find((v) => v.id === 'innova-crysta')?.id || catalog[0]?.id || '',
      });
    },
  };
});
