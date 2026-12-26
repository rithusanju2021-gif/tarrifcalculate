import { create } from 'zustand';
import apiClient, { directOsrmRoadDistance } from '../services/apiClient';
import { calculateMultiDayTour } from './pricingEngine';
import { safeGetItem, safeSetItem, safeRemoveItem } from '../services/storageService';
import { hasValidCoordinates } from '../utils/validators';
import {
  makeLegKey,
  reorderArray,
  renumberDays,
  buildRoutePairs,
  cloneDayWithFreshIds,
  validateStopInput,
  pruneOverridesForStop,
  mergeLegsPreservingValid,
} from '../utils/itinerary';

const SESSION_KEY = 'rtt_multiday_session_v2';

const INITIAL_DAYS = [
  {
    id: 'day-init-1',
    day_number: 1,
    title: 'Chennai to Mahabalipuram & Puducherry',
    overnight_halt: 'Puducherry (Pondicherry)',
    stops: [
      { id: 'd1-s1', name: 'Chennai', lat: 13.0827, lng: 80.2707 },
      { id: 'd1-s2', name: 'Mahabalipuram', lat: 12.6269, lng: 80.1927 },
      { id: 'd1-s3', name: 'Puducherry (Pondicherry)', lat: 11.9416, lng: 79.8083 },
    ],
    manualOverrides: {},
    manualTotalKmOverride: null,
    includeReturn: false,
    legs: [],
    actual_km: 0,
    duration_min: 0,
    hasRoutingError: false,
    distanceError: null,
    routeSource: '',
    tariffOverrides: null,
    tariffMethodOverride: null,
    legacySubMethod: null,
  },
  {
    id: 'day-init-2',
    day_number: 2,
    title: 'Puducherry to Chidambaram & Thanjavur',
    overnight_halt: 'Thanjavur',
    stops: [
      { id: 'd2-s1', name: 'Puducherry (Pondicherry)', lat: 11.9416, lng: 79.8083 },
      { id: 'd2-s2', name: 'Chidambaram', lat: 11.3992, lng: 79.6935 },
      { id: 'd2-s3', name: 'Thanjavur', lat: 10.7870, lng: 79.1378 },
    ],
    manualOverrides: {},
    manualTotalKmOverride: null,
    includeReturn: false,
    legs: [],
    actual_km: 0,
    duration_min: 0,
    hasRoutingError: false,
    distanceError: null,
    routeSource: '',
    tariffOverrides: null,
    tariffMethodOverride: null,
    legacySubMethod: null,
  },
  {
    id: 'day-init-3',
    day_number: 3,
    title: 'Thanjavur to Trichy & Madurai',
    overnight_halt: 'Madurai',
    stops: [
      { id: 'd3-s1', name: 'Thanjavur', lat: 10.7870, lng: 79.1378 },
      { id: 'd3-s2', name: 'Tiruchirappalli (Trichy)', lat: 10.7905, lng: 78.7047 },
      { id: 'd3-s3', name: 'Madurai', lat: 9.9252, lng: 78.1198 },
    ],
    manualOverrides: {},
    manualTotalKmOverride: null,
    includeReturn: false,
    legs: [],
    actual_km: 0,
    duration_min: 0,
    hasRoutingError: false,
    distanceError: null,
    routeSource: '',
    tariffOverrides: null,
    tariffMethodOverride: null,
    legacySubMethod: null,
  },
];

const EMPTY_CUSTOMER = {
  name: '',
  phone: '',
  email: '',
  pickup_date: '',
  return_date: '',
  pickup_time: '',
  passengers: '',
  pickup_address: '',
  notes: '',
};

const EMPTY_CHARGES = {
  toll: 0,
  parking: 0,
  permit: 0,
  other: 0,
  other_label: 'Other Charges',
};

function loadSession() {
  try {
    const raw = safeGetItem('session', SESSION_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return null;
}

const dayRequestTokens = {};

export const useMultiDayStore = create((set, get) => {
  const saved = loadSession();

  return {
    tourName: saved?.tourName || 'South India Heritage & Temple Tour (3 Days)',
    days: saved?.days?.length ? saved.days : INITIAL_DAYS,
    activeDayIndex: 0,
    isCalculating: false,
    calculatingDayIds: {},
    minBillingDaysOverride: saved?.minBillingDaysOverride ?? null,
    packageAdditionalCharges: saved?.packageAdditionalCharges || EMPTY_CHARGES,
    packageNightCharge: saved?.packageNightCharge ?? 0,
    packageDiscount: saved?.packageDiscount ?? 0,
    packageTotalKmOverride: saved?.packageTotalKmOverride ?? null,
    customer: saved?.customer || EMPTY_CUSTOMER,

    persistState: () => {
      const s = get();
      safeSetItem(
        'session',
        SESSION_KEY,
        JSON.stringify({
          tourName: s.tourName,
          days: s.days,
          minBillingDaysOverride: s.minBillingDaysOverride,
          packageAdditionalCharges: s.packageAdditionalCharges,
          packageNightCharge: s.packageNightCharge,
          packageDiscount: s.packageDiscount,
          packageTotalKmOverride: s.packageTotalKmOverride,
          customer: s.customer,
        })
      );
    },

    setTourName: (tourName) => {
      set({ tourName });
      get().persistState();
    },

    setActiveDayIndex: (idx) => {
      const maxIdx = Math.max(0, get().days.length - 1);
      set({ activeDayIndex: Math.min(Math.max(0, idx), maxIdx) });
    },

    setCustomerField: (field, value) => {
      set({ customer: { ...get().customer, [field]: value } });
      get().persistState();
    },

    setPackageAdditionalCharges: (updates) => {
      set({ packageAdditionalCharges: { ...get().packageAdditionalCharges, ...updates } });
      get().persistState();
    },

    setPackageNightCharge: (val) => {
      const n = val === '' || val === null ? 0 : parseFloat(val);
      set({ packageNightCharge: Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0 });
      get().persistState();
    },

    setPackageDiscount: (val) => {
      const n = val === '' || val === null ? 0 : parseFloat(val);
      set({ packageDiscount: Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0 });
      get().persistState();
    },

    setPackageTotalKmOverride: (val) => {
      if (val === '' || val === null || val === undefined) {
        set({ packageTotalKmOverride: null });
        get().persistState();
        return { ok: true };
      }
      const parsed = parseFloat(val);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return { ok: false, error: 'Package total distance must be a valid non-negative number.' };
      }
      set({ packageTotalKmOverride: Math.round(parsed * 100) / 100 });
      get().persistState();
      return { ok: true };
    },

    setDayTotalKmOverride: (dayIndex, val) => {
      let nextVal = null;
      if (val !== '' && val !== null && val !== undefined) {
        const parsed = parseFloat(val);
        if (!Number.isFinite(parsed) || parsed < 0) {
          return { ok: false, error: `Day ${dayIndex + 1} distance override must be a valid non-negative number.` };
        }
        nextVal = Math.round(parsed * 100) / 100;
      }
      const updated = get().days.map((d, i) =>
        i === dayIndex ? { ...d, manualTotalKmOverride: nextVal } : d
      );
      set({ days: updated });
      get().persistState();
      return { ok: true };
    },

    setMinBillingDaysOverride: (val) => {
      const n = val === '' || val === null ? null : Math.max(1, parseInt(val, 10) || 1);
      set({ minBillingDaysOverride: n });
      get().persistState();
    },

    addDay: () => {
      const { days } = get();
      const prev = days[days.length - 1];
      const nextNum = days.length + 1;
      const lastStop = prev?.stops?.[prev.stops.length - 1];
      const haltName = prev?.overnight_halt?.trim() || '';
      const startName = haltName || lastStop?.name || '';
      // Fix AUD-001: NEVER attach previous stop's or Chennai's coordinates to arbitrary typed halt text!
      const matchesLastStop =
        lastStop &&
        startName.toLowerCase() === String(lastStop.name || '').trim().toLowerCase() &&
        hasValidCoordinates(lastStop);
      const startStops = startName
        ? [{
            id: `d${Date.now()}-s1`,
            name: startName,
            lat: matchesLastStop ? Number(lastStop.lat) : null,
            lng: matchesLastStop ? Number(lastStop.lng) : null,
          }]
        : [];

      const newDay = {
        id: `day-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        day_number: nextNum,
        title: startName ? `Day ${nextNum}: ${startName} Sightseeing` : `Day ${nextNum}: Sightseeing`,
        overnight_halt: '',
        stops: startStops,
        manualOverrides: {},
        manualTotalKmOverride: null,
        includeReturn: false,
        legs: [],
        actual_km: 0,
        duration_min: 0,
        hasRoutingError: false,
        distanceError: null,
        routeSource: '',
        tariffOverrides: null,
        tariffMethodOverride: null,
        legacySubMethod: null,
      };
      const updated = renumberDays([...days, newDay]);
      set({ days: updated, activeDayIndex: updated.length - 1 });
      get().persistState();
    },

    copyDay: (dayIndex) => {
      const { days } = get();
      const src = days[dayIndex];
      if (!src) return;
      const clone = { ...cloneDayWithFreshIds(src), distanceError: null };
      const updated = [...days];
      updated.splice(dayIndex + 1, 0, clone);
      set({ days: renumberDays(updated), activeDayIndex: dayIndex + 1 });
      get().persistState();
    },

    reorderDay: (fromIdx, toIdx) => {
      const { days } = get();
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= days.length || toIdx >= days.length || fromIdx === toIdx) return;
      const moved = renumberDays(reorderArray(days, fromIdx, toIdx));
      set({ days: moved, activeDayIndex: toIdx });
      get().persistState();
    },

    removeDay: (dayIndex) => {
      const { days, activeDayIndex } = get();
      if (days.length <= 1) return false;
      const updated = renumberDays(days.filter((_, i) => i !== dayIndex));
      set({ days: updated, activeDayIndex: Math.min(activeDayIndex, updated.length - 1) });
      get().persistState();
      return true;
    },

    updateDayProperty: (dayIndex, property, value) => {
      const updated = get().days.map((d, i) => (i === dayIndex ? { ...d, [property]: value } : d));
      set({ days: updated });
      get().persistState();
      if (property === 'includeReturn') {
        get().calculateDayDistances(dayIndex);
      }
    },

    syncNextDayStartFromHalt: (dayIndex) => {
      const { days } = get();
      const current = days[dayIndex];
      const next = days[dayIndex + 1];
      if (!current || !next) return false;
      const haltName = current.overnight_halt?.trim();
      const lastStop = current.stops?.[current.stops.length - 1];
      if (!haltName && !lastStop) return false;
      const startName = haltName || lastStop.name;
      // Fix AUD-001: Only reuse lastStop coordinates when the name genuinely matches lastStop.
      const matchesLastStop =
        lastStop &&
        startName.toLowerCase() === String(lastStop.name || '').trim().toLowerCase() &&
        hasValidCoordinates(lastStop);
      const startStop = {
        id: `sync-${Date.now()}`,
        name: startName,
        lat: matchesLastStop ? Number(lastStop.lat) : null,
        lng: matchesLastStop ? Number(lastStop.lng) : null,
      };
      const updatedStops = next.stops.length > 0 ? [startStop, ...next.stops.slice(1)] : [startStop];
      const updated = days.map((d, i) => (i === dayIndex + 1 ? { ...d, stops: updatedStops } : d));
      set({ days: updated });
      get().persistState();
      get().calculateDayDistances(dayIndex + 1);
      return true;
    },

    addStopToDay: (dayIndex, location) => {
      const check = validateStopInput(location);
      if (!check.ok) return check;
      const newStop = {
        id: `ds-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: check.name,
        district: check.district,
        state: check.state,
        lat: check.lat,
        lng: check.lng,
      };
      const updated = get().days.map((d, i) =>
        i === dayIndex ? { ...d, stops: [...d.stops, newStop], distanceError: null } : d
      );
      set({ days: updated });
      get().persistState();
      if (updated[dayIndex]?.stops?.length >= 2) {
        get().calculateDayDistances(dayIndex);
      }
      return { ok: true };
    },

    updateStopInDay: (dayIndex, stopId, location) => {
      const check = validateStopInput(location);
      if (!check.ok) return check;
      const day = get().days[dayIndex];
      if (!day) return { ok: false, error: 'Day not found.' };
      const existing = day.stops.find((s) => s.id === stopId);
      if (!existing) return { ok: false, error: 'Stop not found.' };
      const changed =
        existing.name !== check.name ||
        existing.lat !== check.lat ||
        existing.lng !== check.lng;
      const updated = get().days.map((d, i) => {
        if (i !== dayIndex) return d;
        const stops = d.stops.map((s) =>
          s.id === stopId
            ? {
                ...s,
                name: check.name,
                district: check.district,
                state: check.state,
                lat: check.lat,
                lng: check.lng,
              }
            : s
        );
        const manualOverrides = changed
          ? pruneOverridesForStop(d.manualOverrides, stopId)
          : d.manualOverrides;
        return { ...d, stops, manualOverrides, distanceError: null };
      });
      set({ days: updated });
      get().persistState();
      if (changed && updated[dayIndex]?.stops?.length >= 2) {
        get().calculateDayDistances(dayIndex);
      }
      return { ok: true };
    },

    removeStopFromDay: (dayIndex, stopId) => {
      const updated = get().days.map((d, i) =>
        i === dayIndex
          ? {
              ...d,
              stops: d.stops.filter((s) => s.id !== stopId),
              manualOverrides: pruneOverridesForStop(d.manualOverrides, stopId),
              distanceError: null,
            }
          : d
      );
      set({ days: updated });
      get().persistState();
      get().calculateDayDistances(dayIndex);
    },

    reorderStopsInDay: (dayIndex, fromIdx, toIdx) => {
      const updated = get().days.map((d, i) => {
        if (i !== dayIndex) return d;
        const copy = Array.from(d.stops);
        if (fromIdx < 0 || toIdx < 0 || fromIdx >= copy.length || toIdx >= copy.length) return d;
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved);
        return { ...d, stops: copy };
      });
      set({ days: updated });
      get().persistState();
      get().calculateDayDistances(dayIndex);
    },

    setManualLegKmForDay: (dayIndex, legKey, value) => {
      let validationError = null;
      const updated = get().days.map((d, i) => {
        if (i !== dayIndex) return d;
        const nextOverrides = { ...(d.manualOverrides || {}) };
        if (value === '' || value === null || value === undefined) {
          delete nextOverrides[legKey];
        } else {
          const parsed = parseFloat(value);
          if (!Number.isFinite(parsed) || parsed < 0) {
            validationError = 'Manual leg distance must be a valid non-negative number.';
            return d;
          }
          nextOverrides[legKey] = Math.round(parsed * 100) / 100;
        }
        return { ...d, manualOverrides: nextOverrides };
      });
      if (validationError) return { ok: false, error: validationError };
      set({ days: updated });
      get().persistState();
      get().calculateDayDistances(dayIndex);
      return { ok: true };
    },

    setDayTariffOverrides: (dayIndex, updates) => {
      const updated = get().days.map((d, i) =>
        i === dayIndex ? { ...d, tariffOverrides: { ...(d.tariffOverrides || {}), ...updates } } : d
      );
      set({ days: updated });
      get().persistState();
    },

    setDayTariffMethod: (dayIndex, method) => {
      const updated = get().days.map((d, i) =>
        i === dayIndex ? { ...d, tariffMethodOverride: method } : d
      );
      set({ days: updated });
      get().persistState();
    },

    setDayLegacySubMethod: (dayIndex, sub) => {
      const updated = get().days.map((d, i) =>
        i === dayIndex ? { ...d, legacySubMethod: sub } : d
      );
      set({ days: updated });
      get().persistState();
    },

    resetDayTariffOverrides: (dayIndex) => {
      const updated = get().days.map((d, i) =>
        i === dayIndex ? { ...d, tariffOverrides: null, tariffMethodOverride: null, legacySubMethod: null } : d
      );
      set({ days: updated });
      get().persistState();
    },

    clearSession: () => {
      safeRemoveItem('session', SESSION_KEY);
      set({
        tourName: 'South India Heritage & Temple Tour (3 Days)',
        days: INITIAL_DAYS,
        activeDayIndex: 0,
        minBillingDaysOverride: null,
        packageAdditionalCharges: EMPTY_CHARGES,
        packageNightCharge: 0,
        packageDiscount: 0,
        packageTotalKmOverride: null,
        customer: EMPTY_CUSTOMER,
      });
    },

    loadFromHistory: (snapshot) => {
      set({
        tourName: snapshot.title || 'Loaded Multi-Day Tour',
        days: snapshot.days?.length ? renumberDays(snapshot.days) : INITIAL_DAYS,
        activeDayIndex: 0,
        minBillingDaysOverride: snapshot.minBillingDaysOverride ?? null,
        packageAdditionalCharges: snapshot.packageAdditionalCharges || EMPTY_CHARGES,
        packageNightCharge: snapshot.packageNightCharge ?? 0,
        packageDiscount: snapshot.packageDiscount ?? 0,
        packageTotalKmOverride: snapshot.packageTotalKmOverride ?? null,
        customer: snapshot.customer || EMPTY_CUSTOMER,
      });
      get().persistState();
    },

    calculateDayDistances: async (dayIndex) => {
      const day = get().days[dayIndex];
      if (!day) return;
      if (day.stops.length < 2) {
        dayRequestTokens[day.id] = (dayRequestTokens[day.id] || 0) + 1;
        set((state) => {
          const nextCalc = { ...state.calculatingDayIds };
          delete nextCalc[day.id];
          const updated = state.days.map((d) =>
            d.id === day.id
              ? { ...d, legs: [], actual_km: 0, duration_min: 0, hasRoutingError: false, distanceError: null, routeSource: '' }
              : d
          );
          return { days: updated, calculatingDayIds: nextCalc, isCalculating: Object.keys(nextCalc).length > 0 };
        });
        get().persistState();
        return;
      }

      const token = (dayRequestTokens[day.id] || 0) + 1;
      dayRequestTokens[day.id] = token;
      const prevLegs = day.legs || [];
      set((state) => {
        const nextCalc = { ...state.calculatingDayIds, [day.id]: true };
        return { calculatingDayIds: nextCalc, isCalculating: Object.keys(nextCalc).length > 0 };
      });

      const buildDayError = (failedCount, preservedCount) => {
        if (failedCount > 0 && preservedCount > 0) {
          return `${failedCount} leg(s) failed via OSRM and ${preservedCount} leg(s) kept previous valid distance. Enter manual KM or override Day Total Distance.`;
        }
        if (preservedCount > 0) {
          return `Refresh failed for ${preservedCount} leg(s) — preserved previous valid distance. Retry or edit manually.`;
        }
        if (failedCount > 0) {
          return `${failedCount} leg(s) unavailable from OSRM. Enter manual KM or override Day Total Distance.`;
        }
        return null;
      };

      const applyMerged = (rawLegs) => {
        if (dayRequestTokens[day.id] !== token) return;
        const merged = mergeLegsPreservingValid(prevLegs, rawLegs);
        const errText = buildDayError(merged.failedCount, merged.preservedCount);
        set((state) => {
          const nextCalc = { ...state.calculatingDayIds };
          delete nextCalc[day.id];
          const updated = state.days.map((d) =>
            d.id === day.id
              ? {
                  ...d,
                  legs: merged.legs,
                  actual_km: merged.totalKm,
                  duration_min: merged.totalDurationMin,
                  routeSource: merged.routeSource,
                  hasRoutingError: merged.hasRoutingError,
                  distanceError: errText,
                }
              : d
          );
          return { days: updated, calculatingDayIds: nextCalc, isCalculating: Object.keys(nextCalc).length > 0 };
        });
        get().persistState();
      };

      // 1. Try FastAPI backend
      try {
        const resp = await apiClient.post('/routing/multi', {
          stops: day.stops,
          include_return: Boolean(day.includeReturn),
          manual_overrides: day.manualOverrides || {},
        });
        if (resp.data && Array.isArray(resp.data.legs)) {
          applyMerged(resp.data.legs);
          return;
        }
      } catch {
        // fall through to direct OSRM fallback
      }

      // 2. Direct client-side OSRM fallback
      const pairs = buildRoutePairs(day.stops, Boolean(day.includeReturn));
      const legs = [];

      for (const pair of pairs) {
        if (dayRequestTokens[day.id] !== token) return;
        const legKey = makeLegKey(pair.from, pair.to);
        const ov = day.manualOverrides || {};
        if (Object.prototype.hasOwnProperty.call(ov, legKey)) {
          const km = Number(ov[legKey]);
          const dur = Math.round(km * 1.5 * 10) / 10;
          legs.push({ from: pair.from.name, to: pair.to.name, leg_key: legKey, leg_index: pair.legIndex, distance_km: km, duration_min: dur, source: 'MANUAL', success: true, error: '' });
          continue;
        }
        if (pair.from.lat == null || pair.from.lng == null || pair.to.lat == null || pair.to.lng == null) {
          legs.push({ from: pair.from.name, to: pair.to.name, leg_key: legKey, leg_index: pair.legIndex, distance_km: 0, duration_min: 0, source: 'UNAVAILABLE', success: false, error: 'Missing coordinates. Enter manual km.' });
          continue;
        }
        const res = await directOsrmRoadDistance(pair.from.lat, pair.from.lng, pair.to.lat, pair.to.lng);
        if (res && res.success) {
          legs.push({ from: pair.from.name, to: pair.to.name, leg_key: legKey, leg_index: pair.legIndex, distance_km: res.distance_km, duration_min: res.duration_min, source: res.source || 'LIVE', success: true, error: '' });
        } else {
          legs.push({ from: pair.from.name, to: pair.to.name, leg_key: legKey, leg_index: pair.legIndex, distance_km: 0, duration_min: 0, source: 'UNAVAILABLE', success: false, error: 'Routing unavailable. Enter manual km.' });
        }
      }

      applyMerged(legs);
    },

    calculateAllDaysDistances: async () => {
      const count = get().days.length;
      for (let i = 0; i < count; i++) {
        await get().calculateDayDistances(i);
      }
    },

    getTourTotals: (vehicleTariff) => {
      const {
        days,
        minBillingDaysOverride,
        packageAdditionalCharges,
        packageNightCharge,
        packageDiscount,
        packageTotalKmOverride,
      } = get();
      const base = vehicleTariff || {};
      const dayConfigs = days.map((day) => {
        const ov = day.tariffOverrides || {};
        const hasDayOverride =
          day.manualTotalKmOverride !== null &&
          day.manualTotalKmOverride !== undefined &&
          day.manualTotalKmOverride !== '';
        const finalDayKm = hasDayOverride ? Number(day.manualTotalKmOverride) : day.actual_km;
        return {
          ...day,
          calculated_km: day.actual_km,
          actual_km: finalDayKm,
          is_day_km_overridden: hasDayOverride,
          tariff_method: day.tariffMethodOverride || ov.tariff_method || base.multi_day_tariff_method || 'per_km',
          day_rent: ov.day_rent ?? base.day_rent ?? 0,
          included_km: ov.included_km ?? base.included_km ?? 250,
          extra_km_rate: ov.extra_km_rate ?? base.extra_km_rate ?? base.km_rate ?? 0,
          km_rate: ov.km_rate ?? base.km_rate ?? base.extra_km_rate ?? 0,
          min_km_per_day: ov.min_km_per_day ?? base.min_km_per_day ?? base.included_km ?? 250,
          fuel_cost_per_km: ov.fuel_cost_per_km ?? base.fuel_cost_per_km ?? 0,
          driver_bata: ov.driver_bata ?? base.driver_bata ?? 0,
          night_charge: ov.night_charge ?? 0,
          discount: ov.discount ?? 0,
          custom_base_fee: ov.custom_base_fee ?? base.custom_base_fee ?? 0,
          legacy_sub_method: day.legacySubMethod ?? null,
        };
      });
      const minDays = minBillingDaysOverride ?? base.min_billing_days ?? 1;
      return calculateMultiDayTour(
        dayConfigs,
        minDays,
        packageAdditionalCharges,
        packageNightCharge,
        packageDiscount,
        packageTotalKmOverride
      );
    },
  };
});
