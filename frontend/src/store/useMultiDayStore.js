import { create } from 'zustand';
import apiClient, { directOsrmRoadDistance } from '../services/apiClient';
import { calculateMultiDayTour, normalizeToTwoMethods } from './pricingEngine';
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
  markLegsNeedingRecalcForStop,
  recomputeLegSummary,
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
    local_sightseeing_km: 0,
    includeReturn: false,
    legs: [],
    actual_km: 0,
    duration_min: 0,
    hasRoutingError: false,
    distanceError: null,
    routeSource: '',
    tariffOverrides: null,
    tariffMethodOverride: null,
    driverBataMode: 'daily',
    manualDriverBataTotal: 0,
    additionalCharges: { ...EMPTY_CHARGES },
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
    local_sightseeing_km: 0,
    includeReturn: false,
    legs: [],
    actual_km: 0,
    duration_min: 0,
    hasRoutingError: false,
    distanceError: null,
    routeSource: '',
    tariffOverrides: null,
    tariffMethodOverride: null,
    driverBataMode: 'daily',
    manualDriverBataTotal: 0,
    additionalCharges: { ...EMPTY_CHARGES },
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
    local_sightseeing_km: 0,
    includeReturn: false,
    legs: [],
    actual_km: 0,
    duration_min: 0,
    hasRoutingError: false,
    distanceError: null,
    routeSource: '',
    tariffOverrides: null,
    tariffMethodOverride: null,
    driverBataMode: 'daily',
    manualDriverBataTotal: 0,
    additionalCharges: { ...EMPTY_CHARGES },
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
  additional: 0,
  other: 0,
  other_label: 'Other Expenses',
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
const dayInFlightSignatures = {};

function buildDayRouteSignature(day) {
  return JSON.stringify({
    s: (day?.stops || []).map((st) => [st.id || '', st.name || '', st.lat ?? null, st.lng ?? null]),
    r: Boolean(day?.includeReturn),
    m: day?.manualOverrides || {},
  });
}

export const useMultiDayStore = create((set, get) => {
  const saved = loadSession();

  return {
    tourName: saved?.tourName || 'South India Heritage & Temple Tour (3 Days)',
    days: saved?.days?.length ? saved.days : INITIAL_DAYS,
    activeDayIndex: 0,
    isCalculating: false,
    calculatingDayIds: {},
    recalculatingLegKey: null,
    minBillingDaysOverride: saved?.minBillingDaysOverride ?? null,
    packageAdditionalCharges: { ...EMPTY_CHARGES, ...(saved?.packageAdditionalCharges || {}) },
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

    setDayLocalSightseeingKm: (dayIndex, val) => {
      let nextVal = 0;
      if (val !== '' && val !== null && val !== undefined) {
        const parsed = parseFloat(val);
        if (!Number.isFinite(parsed) || parsed < 0) {
          return { ok: false, error: `Day ${dayIndex + 1} Local Sightseeing KM must be a valid non-negative number.` };
        }
        nextVal = Math.round(parsed * 100) / 100;
      }
      const updated = get().days.map((d, i) =>
        i === dayIndex ? { ...d, local_sightseeing_km: nextVal } : d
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
        country: check.country,
        place_id: check.place_id,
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
      const updatedStop = {
        ...existing,
        name: check.name,
        district: check.district,
        state: check.state,
        country: check.country,
        place_id: check.place_id,
        lat: check.lat,
        lng: check.lng,
      };
      const updated = get().days.map((d, i) => {
        if (i !== dayIndex) return d;
        const stops = d.stops.map((s) => (s.id === stopId ? updatedStop : s));
        const markedLegs = changed
          ? markLegsNeedingRecalcForStop(d.legs, stopId, updatedStop, d.manualOverrides)
          : d.legs;
        const summary = recomputeLegSummary(markedLegs);
        return {
          ...d,
          stops,
          legs: summary.legs,
          actual_km: summary.totalKm,
          duration_min: summary.totalDurationMin,
          routeSource: summary.routeSource,
          hasRoutingError: summary.hasRoutingError,
          distanceError:
            summary.needsRecalcCount > 0
              ? `${summary.needsRecalcCount} leg(s) kept their manual distance after an endpoint change — click Recalc on the leg or edit its KM.`
              : null,
        };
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
      const day = get().days[dayIndex];
      if (!day) return { ok: false, error: 'Day not found.' };
      if (value === '' || value === null || value === undefined) {
        const updated = get().days.map((d, i) => {
          if (i !== dayIndex) return d;
          const nextOverrides = { ...(d.manualOverrides || {}) };
          delete nextOverrides[legKey];
          return { ...d, manualOverrides: nextOverrides };
        });
        set({ days: updated });
        get().persistState();
        get().recalculateDayLeg(dayIndex, legKey);
        return { ok: true };
      }
      const parsed = parseFloat(value);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return { ok: false, error: 'Manual leg distance must be a valid non-negative number.' };
      }
      const km = Math.round(parsed * 100) / 100;
      const dur = Math.round(km * 1.5 * 10) / 10;
      const nowIso = new Date().toISOString();
      const updated = get().days.map((d, i) => {
        if (i !== dayIndex) return d;
        const nextOverrides = { ...(d.manualOverrides || {}), [legKey]: km };
        const nextLegs = (d.legs || []).map((leg) =>
          leg.leg_key === legKey
            ? {
                ...leg,
                distance_km: km,
                duration_min: dur,
                source: 'MANUAL',
                success: true,
                error: '',
                needs_recalculation: false,
                calculation_status: 'MANUAL',
                last_updated: nowIso,
                preserved_from_error: false,
                refresh_error: '',
              }
            : leg
        );
        const summary = recomputeLegSummary(nextLegs);
        return {
          ...d,
          manualOverrides: nextOverrides,
          legs: summary.legs,
          actual_km: summary.totalKm,
          duration_min: summary.totalDurationMin,
          routeSource: summary.routeSource,
          hasRoutingError: summary.hasRoutingError,
          distanceError: null,
        };
      });
      set({ days: updated });
      get().persistState();
      return { ok: true };
    },

    recalculateDayLeg: async (dayIndex, legKey) => {
      const day = get().days[dayIndex];
      if (!day) return;
      const [fromId, toId] = String(legKey || '').split('::');
      const fromStop = day.stops.find((s) => (s.id || s.name) === fromId);
      const toStop = day.stops.find((s) => (s.id || s.name) === toId);
      const targetLeg = (day.legs || []).find((l) => l.leg_key === legKey);
      if (!fromStop || !toStop) {
        get().calculateDayDistances(dayIndex);
        return;
      }
      if (fromStop.lat == null || fromStop.lng == null || toStop.lat == null || toStop.lng == null) {
        set({
          days: get().days.map((d) =>
            d.id === day.id
              ? {
                  ...d,
                  distanceError: `Cannot auto-calculate "${fromStop.name} → ${toStop.name}" — coordinates missing. Pick a mapped location or enter manual KM.`,
                }
              : d
          ),
        });
        return;
      }

      const fullKey = `${day.id}:${legKey}`;
      set({ recalculatingLegKey: fullKey });
      let res = null;
      try {
        const resp = await apiClient.post('/routing/leg', {
          lat1: fromStop.lat,
          lng1: fromStop.lng,
          lat2: toStop.lat,
          lng2: toStop.lng,
          origin_name: fromStop.name,
          dest_name: toStop.name,
        });
        if (resp.data?.success) res = resp.data;
      } catch {
        // Fall through to direct OSRM
      }
      if (!res) {
        res = await directOsrmRoadDistance(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng);
      }

      if (!res || !res.success) {
        set({
          recalculatingLegKey: null,
          days: get().days.map((d) =>
            d.id === day.id
              ? {
                  ...d,
                  distanceError: targetLeg?.source === 'MANUAL'
                    ? `Could not recalculate "${fromStop.name} → ${toStop.name}" — kept manual distance (${targetLeg.distance_km} km).`
                    : `Could not calculate "${fromStop.name} → ${toStop.name}". Enter manual KM below.`,
                }
              : d
          ),
        });
        return;
      }

      const nowIso = new Date().toISOString();
      set({
        recalculatingLegKey: null,
        days: get().days.map((d) => {
          if (d.id !== day.id) return d;
          const nextOverrides = { ...(d.manualOverrides || {}) };
          delete nextOverrides[legKey];
          const nextLegs = (d.legs || []).map((leg) =>
            leg.leg_key === legKey
              ? {
                  ...leg,
                  from: fromStop.name,
                  to: toStop.name,
                  from_lat: fromStop.lat,
                  from_lng: fromStop.lng,
                  to_lat: toStop.lat,
                  to_lng: toStop.lng,
                  distance_km: res.distance_km,
                  duration_min: res.duration_min,
                  source: res.source || 'LIVE',
                  success: true,
                  error: '',
                  needs_recalculation: false,
                  calculation_status: 'CALCULATED',
                  last_updated: nowIso,
                  preserved_from_error: false,
                  refresh_error: '',
                }
              : leg
          );
          const summary = recomputeLegSummary(nextLegs);
          return {
            ...d,
            manualOverrides: nextOverrides,
            legs: summary.legs,
            actual_km: summary.totalKm,
            duration_min: summary.totalDurationMin,
            routeSource: summary.routeSource,
            hasRoutingError: summary.hasRoutingError,
            distanceError: null,
          };
        }),
      });
      get().persistState();
    },

    setDayTariffOverrides: (dayIndex, updates) => {
      const updated = get().days.map((d, i) =>
        i === dayIndex ? { ...d, tariffOverrides: { ...(d.tariffOverrides || {}), ...updates } } : d
      );
      set({ days: updated });
      get().persistState();
    },

    setDayTariffMethod: (dayIndex, method) => {
      const normalized = normalizeToTwoMethods(method);
      const updated = get().days.map((d, i) =>
        i === dayIndex ? { ...d, tariffMethodOverride: normalized } : d
      );
      set({ days: updated });
      get().persistState();
    },

    setDayDriverBataMode: (dayIndex, mode) => {
      const normalized = mode === 'total' ? 'total' : 'daily';
      const updated = get().days.map((d, i) =>
        i === dayIndex ? { ...d, driverBataMode: normalized } : d
      );
      set({ days: updated });
      get().persistState();
    },

    setDayManualBataTotal: (dayIndex, val) => {
      const n = val === '' || val === null ? 0 : parseFloat(val);
      const clean = Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
      const updated = get().days.map((d, i) =>
        i === dayIndex ? { ...d, manualDriverBataTotal: clean } : d
      );
      set({ days: updated });
      get().persistState();
    },

    setDayAdditionalCharges: (dayIndex, updates) => {
      const updated = get().days.map((d, i) =>
        i === dayIndex
          ? { ...d, additionalCharges: { ...EMPTY_CHARGES, ...(d.additionalCharges || {}), ...updates } }
          : d
      );
      set({ days: updated });
      get().persistState();
    },

    applyPricingToAllDays: (sourceDayIndex, baseVehicleTariff = null) => {
      const { days } = get();
      const src = days[sourceDayIndex];
      if (!src) return;
      const base = baseVehicleTariff || {};
      const srcOv = src.tariffOverrides || {};
      const method = normalizeToTwoMethods(
        src.tariffMethodOverride || srcOv.tariff_method || base.multi_day_tariff_method || 'km_wise'
      );
      const sharedOverrides = {
        day_rent: srcOv.day_rent ?? base.day_rent ?? 0,
        km_rate: srcOv.km_rate ?? base.km_rate ?? base.extra_km_rate ?? 0,
        extra_km_rate: srcOv.extra_km_rate ?? base.extra_km_rate ?? base.km_rate ?? 0,
        fuel_cost_per_km: srcOv.fuel_cost_per_km ?? base.fuel_cost_per_km ?? 0,
        driver_bata: srcOv.driver_bata ?? base.driver_bata ?? 0,
        night_charge: srcOv.night_charge ?? 0,
        discount: srcOv.discount ?? 0,
      };
      const sharedBataMode = src.driverBataMode === 'total' ? 'total' : 'daily';
      const sharedManualBata = Number(src.manualDriverBataTotal) || 0;
      const updated = days.map((d) => ({
        ...d,
        tariffMethodOverride: method,
        tariffOverrides: { ...(d.tariffOverrides || {}), ...sharedOverrides },
        driverBataMode: sharedBataMode,
        manualDriverBataTotal: sharedManualBata,
      }));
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
        i === dayIndex
          ? {
              ...d,
              tariffOverrides: null,
              tariffMethodOverride: null,
              driverBataMode: 'daily',
              manualDriverBataTotal: 0,
              additionalCharges: { ...EMPTY_CHARGES },
              legacySubMethod: null,
            }
          : d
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

      const signature = buildDayRouteSignature(day);
      if (get().calculatingDayIds?.[day.id] && dayInFlightSignatures[day.id] === signature) {
        return;
      }
      dayInFlightSignatures[day.id] = signature;
      const token = (dayRequestTokens[day.id] || 0) + 1;
      dayRequestTokens[day.id] = token;
      const prevLegs = day.legs || [];
      set((state) => {
        const nextCalc = { ...state.calculatingDayIds, [day.id]: true };
        return { calculatingDayIds: nextCalc, isCalculating: Object.keys(nextCalc).length > 0 };
      });

      const buildDayError = (failedCount, preservedCount, needsRecalcCount) => {
        if (needsRecalcCount > 0 && failedCount === 0 && preservedCount === 0) {
          return `${needsRecalcCount} leg(s) kept their manual distance after an endpoint change — click Recalc on the leg or edit its KM.`;
        }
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
        delete dayInFlightSignatures[day.id];
        const merged = mergeLegsPreservingValid(prevLegs, rawLegs, day.manualOverrides || {});
        const errText = buildDayError(merged.failedCount, merged.preservedCount, merged.needsRecalcCount);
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

      // 1. Try FastAPI backend (capped at 30 stops; >30 falls through to direct OSRM)
      if (day.stops.length <= 30) {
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
      }

      // 2. Direct client-side OSRM fallback
      const pairs = buildRoutePairs(day.stops, Boolean(day.includeReturn));
      const legs = [];
      const nowIso = new Date().toISOString();

      for (const pair of pairs) {
        if (dayRequestTokens[day.id] !== token) return;
        const legKey = makeLegKey(pair.from, pair.to);
        const ov = day.manualOverrides || {};
        if (Object.prototype.hasOwnProperty.call(ov, legKey)) {
          const km = Number(ov[legKey]);
          const dur = Math.round(km * 1.5 * 10) / 10;
          legs.push({ from: pair.from.name, to: pair.to.name, from_lat: pair.from.lat ?? null, from_lng: pair.from.lng ?? null, to_lat: pair.to.lat ?? null, to_lng: pair.to.lng ?? null, leg_key: legKey, leg_index: pair.legIndex, distance_km: km, duration_min: dur, source: 'MANUAL', calculation_status: 'MANUAL', last_updated: nowIso, success: true, error: '' });
          continue;
        }
        if (pair.from.lat == null || pair.from.lng == null || pair.to.lat == null || pair.to.lng == null) {
          legs.push({ from: pair.from.name, to: pair.to.name, from_lat: pair.from.lat ?? null, from_lng: pair.from.lng ?? null, to_lat: pair.to.lat ?? null, to_lng: pair.to.lng ?? null, leg_key: legKey, leg_index: pair.legIndex, distance_km: 0, duration_min: 0, source: 'UNAVAILABLE', calculation_status: 'UNAVAILABLE', last_updated: nowIso, success: false, error: 'Missing coordinates. Enter manual km.' });
          continue;
        }
        const res = await directOsrmRoadDistance(pair.from.lat, pair.from.lng, pair.to.lat, pair.to.lng);
        if (res && res.success) {
          legs.push({ from: pair.from.name, to: pair.to.name, from_lat: pair.from.lat, from_lng: pair.from.lng, to_lat: pair.to.lat, to_lng: pair.to.lng, leg_key: legKey, leg_index: pair.legIndex, distance_km: res.distance_km, duration_min: res.duration_min, source: res.source || 'LIVE', calculation_status: 'CALCULATED', last_updated: nowIso, success: true, error: '' });
        } else {
          legs.push({ from: pair.from.name, to: pair.to.name, from_lat: pair.from.lat, from_lng: pair.from.lng, to_lat: pair.to.lat, to_lng: pair.to.lng, leg_key: legKey, leg_index: pair.legIndex, distance_km: 0, duration_min: 0, source: 'UNAVAILABLE', calculation_status: 'UNAVAILABLE', last_updated: nowIso, success: false, error: 'Routing unavailable. Enter manual km.' });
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
        const routeKm = Number(day.actual_km) || 0;
        const sightseeingKm = hasDayOverride ? 0 : Math.max(0, Number(day.local_sightseeing_km) || 0);
        return {
          ...day,
          calculated_km: routeKm,
          actual_km: hasDayOverride ? Number(day.manualTotalKmOverride) : routeKm,
          local_sightseeing_km: sightseeingKm,
          is_day_km_overridden: hasDayOverride,
          tariff_method: normalizeToTwoMethods(
            day.tariffMethodOverride || ov.tariff_method || base.multi_day_tariff_method || 'km_wise'
          ),
          day_rent: ov.day_rent ?? base.day_rent ?? 0,
          included_km: ov.included_km ?? base.included_km ?? 250,
          extra_km_rate: ov.extra_km_rate ?? base.extra_km_rate ?? base.km_rate ?? 0,
          km_rate: ov.km_rate ?? base.km_rate ?? base.extra_km_rate ?? 0,
          min_km_per_day: ov.min_km_per_day ?? base.min_km_per_day ?? base.included_km ?? 250,
          fuel_cost_per_km: ov.fuel_cost_per_km ?? base.fuel_cost_per_km ?? 0,
          driver_bata: ov.driver_bata ?? base.driver_bata ?? 0,
          driver_bata_mode: day.driverBataMode === 'total' ? 'total' : 'daily',
          manual_driver_bata_total: Number(day.manualDriverBataTotal) || 0,
          additional_charges: { ...EMPTY_CHARGES, ...(day.additionalCharges || {}) },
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
