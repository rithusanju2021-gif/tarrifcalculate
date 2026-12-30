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

const SESSION_KEY = 'rtt_multiday_session_v4';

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

export const EMPTY_CHARGES = {
  toll: 0,
  parking: 0,
  permit: 0,
  additional: 0,
  other: 0,
  other_label: 'Other Expenses',
  custom_expenses: [],
};

const EMPTY_TARIFF = {
  day_rent: 0,
  included_km: 0,
  extra_km_rate: 0,
  km_rate: 0,
  fuel_cost_per_km: 0,
  driver_bata: 0,
  night_charge: 0,
  discount: 0,
};

function makeDayId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `day-${crypto.randomUUID()}`;
  }
  return `day-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function makeExpenseId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `exp-${crypto.randomUUID()}`;
  }
  return `exp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeCharges(raw) {
  return {
    ...EMPTY_CHARGES,
    ...(raw || {}),
    custom_expenses: Array.isArray(raw?.custom_expenses) ? raw.custom_expenses : [],
  };
}

export function createBlankDay(dayNumber = 1) {
  return {
    id: makeDayId(),
    day_number: dayNumber,
    title: '',
    overnight_halt: '',
    vehicleNameOverride: '',
    stops: [],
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
    tariffOverrides: { ...EMPTY_TARIFF },
    tariffMethodOverride: 'day_rent_fuel',
    tripDays: 1,
    bataDays: 1,
    includedKmScope: 'per_day',
    driverBataMode: 'daily',
    manualDriverBataTotal: 0,
    additionalCharges: normalizeCharges(null),
    legacySubMethod: null,
  };
}

function normalizeDay(day, idx) {
  const id = day?.id ? String(day.id) : makeDayId();
  return {
    ...createBlankDay(idx + 1),
    ...day,
    id,
    day_number: idx + 1,
    stops: Array.isArray(day?.stops) ? day.stops : [],
    legs: Array.isArray(day?.legs) ? day.legs : [],
    manualOverrides: day?.manualOverrides || {},
    local_sightseeing_km: Number(day?.local_sightseeing_km) || 0,
    actual_km: Number(day?.actual_km) || 0,
    duration_min: Number(day?.duration_min) || 0,
    tripDays: Math.max(1, parseInt(day?.tripDays, 10) || 1),
    bataDays:
      day?.bataDays !== undefined && day?.bataDays !== null
        ? Math.max(0, parseInt(day.bataDays, 10) || 0)
        : 1,
    includedKmScope: day?.includedKmScope === 'per_trip' ? 'per_trip' : 'per_day',
    driverBataMode: day?.driverBataMode === 'total' ? 'total' : 'daily',
    manualDriverBataTotal: Number(day?.manualDriverBataTotal) || 0,
    tariffMethodOverride: normalizeToTwoMethods(day?.tariffMethodOverride || 'day_rent_fuel'),
    tariffOverrides: { ...EMPTY_TARIFF, ...(day?.tariffOverrides || {}) },
    additionalCharges: normalizeCharges(day?.additionalCharges),
  };
}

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

function findDayById(days, dayId) {
  return days.find((d) => d.id === dayId) || null;
}

export const useMultiDayStore = create((set, get) => {
  const saved = loadSession();
  const initialDays = Array.isArray(saved?.days)
    ? renumberDays(saved.days.map(normalizeDay))
    : [];
  const initialActiveId =
    saved?.activeDayId && initialDays.some((d) => d.id === saved.activeDayId)
      ? saved.activeDayId
      : initialDays[0]?.id || null;

  return {
    tourName: saved?.tourName || '',
    vehicleName: saved?.vehicleName || '',
    days: initialDays,
    activeDayId: initialActiveId,
    isCalculating: false,
    calculatingDayIds: {},
    recalculatingLegKey: null,
    minBillingDaysOverride: saved?.minBillingDaysOverride ?? null,
    packageAdditionalCharges: normalizeCharges(saved?.packageAdditionalCharges),
    packageNightCharge: Number(saved?.packageNightCharge) || 0,
    packageDiscount: Number(saved?.packageDiscount) || 0,
    packageTotalKmOverride: saved?.packageTotalKmOverride ?? null,
    customer: { ...EMPTY_CUSTOMER, ...(saved?.customer || {}) },

    persistState: () => {
      const s = get();
      safeSetItem(
        'session',
        SESSION_KEY,
        JSON.stringify({
          tourName: s.tourName,
          vehicleName: s.vehicleName,
          days: s.days,
          activeDayId: s.activeDayId,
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

    setVehicleName: (vehicleName) => {
      set({ vehicleName });
      get().persistState();
    },

    setActiveDayId: (dayId) => {
      const { days } = get();
      if (dayId === null || dayId === undefined) {
        set({ activeDayId: days[0]?.id || null });
        get().persistState();
        return;
      }
      if (days.some((d) => d.id === dayId)) {
        set({ activeDayId: dayId });
        get().persistState();
      }
    },

    setCustomerField: (field, value) => {
      set({ customer: { ...get().customer, [field]: value } });
      get().persistState();
    },

    setPackageAdditionalCharges: (updates) => {
      set({ packageAdditionalCharges: normalizeCharges({ ...get().packageAdditionalCharges, ...updates }) });
      get().persistState();
    },

    addPackageCustomExpense: (label = '', amount = 0) => {
      const curr = normalizeCharges(get().packageAdditionalCharges);
      const item = {
        id: makeExpenseId(),
        label: String(label || '').trim(),
        amount: Number.isFinite(Number(amount)) && Number(amount) >= 0 ? Number(amount) : 0,
      };
      set({ packageAdditionalCharges: { ...curr, custom_expenses: [...curr.custom_expenses, item] } });
      get().persistState();
    },

    updatePackageCustomExpense: (expId, updates) => {
      const curr = normalizeCharges(get().packageAdditionalCharges);
      set({
        packageAdditionalCharges: {
          ...curr,
          custom_expenses: curr.custom_expenses.map((item) => {
            if (item.id !== expId) return item;
            const nextAmt =
              updates.amount !== undefined
                ? Number.isFinite(Number(updates.amount)) && Number(updates.amount) >= 0
                  ? Number(updates.amount)
                  : 0
                : item.amount;
            return { ...item, ...updates, amount: nextAmt };
          }),
        },
      });
      get().persistState();
    },

    removePackageCustomExpense: (expId) => {
      const curr = normalizeCharges(get().packageAdditionalCharges);
      set({
        packageAdditionalCharges: {
          ...curr,
          custom_expenses: curr.custom_expenses.filter((item) => item.id !== expId),
        },
      });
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

    setMinBillingDaysOverride: (val) => {
      const n = val === '' || val === null ? null : Math.max(1, parseInt(val, 10) || 1);
      set({ minBillingDaysOverride: n });
      get().persistState();
    },

    // Creates a completely blank day with a stable UUID — zero auto-inserted locations or rates.
    addDay: () => {
      const { days } = get();
      const newDay = createBlankDay(days.length + 1);
      const updated = renumberDays([...days, newDay]);
      set({ days: updated, activeDayId: newDay.id });
      get().persistState();
      return newDay;
    },

    // Directly set the exact number of tour days (preserves existing days when growing,
    // trims trailing days when shrinking; cancels in-flight routing for removed days).
    setDayCount: (targetCount) => {
      const n = Math.max(0, Math.min(90, parseInt(targetCount, 10) || 0));
      const { days, activeDayId, calculatingDayIds } = get();
      if (n === days.length) return days;
      if (n > days.length) {
        const additions = [];
        for (let i = days.length; i < n; i += 1) {
          additions.push(createBlankDay(i + 1));
        }
        const updated = renumberDays([...days, ...additions]);
        set({
          days: updated,
          activeDayId: activeDayId && updated.some((d) => d.id === activeDayId) ? activeDayId : updated[0]?.id || null,
        });
        get().persistState();
        return updated;
      }
      const removed = days.slice(n);
      const nextCalc = { ...calculatingDayIds };
      removed.forEach((d) => {
        dayRequestTokens[d.id] = (dayRequestTokens[d.id] || 0) + 1;
        delete dayInFlightSignatures[d.id];
        delete nextCalc[d.id];
      });
      const updated = renumberDays(days.slice(0, n));
      set({
        days: updated,
        activeDayId:
          updated.length === 0
            ? null
            : updated.some((d) => d.id === activeDayId)
              ? activeDayId
              : updated[updated.length - 1].id,
        calculatingDayIds: nextCalc,
        isCalculating: Object.keys(nextCalc).length > 0,
      });
      get().persistState();
      return updated;
    },

    copyDay: (dayId) => {
      const { days } = get();
      const idx = days.findIndex((d) => d.id === dayId);
      if (idx === -1) return null;
      const src = days[idx];
      const baseClone = cloneDayWithFreshIds(src);
      const freshId = makeDayId();
      const clone = normalizeDay(
        {
          ...baseClone,
          id: freshId,
          title: src.title ? `${src.title} (Copy)` : '',
          additionalCharges: {
            ...normalizeCharges(src.additionalCharges),
            custom_expenses: normalizeCharges(src.additionalCharges).custom_expenses.map((ex) => ({
              ...ex,
              id: makeExpenseId(),
            })),
          },
          distanceError: null,
        },
        idx + 1
      );
      const updated = [...days];
      updated.splice(idx + 1, 0, clone);
      const renumbered = renumberDays(updated);
      set({ days: renumbered, activeDayId: clone.id });
      get().persistState();
      return clone;
    },

    moveDay: (dayId, direction) => {
      const { days } = get();
      const fromIdx = days.findIndex((d) => d.id === dayId);
      const toIdx = fromIdx + direction;
      if (fromIdx === -1 || toIdx < 0 || toIdx >= days.length || fromIdx === toIdx) return;
      const moved = renumberDays(reorderArray(days, fromIdx, toIdx));
      set({ days: moved, activeDayId: dayId });
      get().persistState();
    },

    // Works for Day 1, any middle day, OR the last remaining day.
    // Keeps activeDayId pointing at the exact same day object if another day is deleted!
    removeDay: (dayId) => {
      const { days, activeDayId, calculatingDayIds } = get();
      const removeIdx = days.findIndex((d) => d.id === dayId);
      if (removeIdx === -1) return false;

      // Cancel any in-flight distance request belonging to the deleted day
      dayRequestTokens[dayId] = (dayRequestTokens[dayId] || 0) + 1;
      delete dayInFlightSignatures[dayId];

      const nextCalc = { ...calculatingDayIds };
      delete nextCalc[dayId];

      const updated = renumberDays(days.filter((d) => d.id !== dayId));
      let nextActiveId = activeDayId;
      if (updated.length === 0) {
        nextActiveId = null;
      } else if (activeDayId === dayId || !updated.some((d) => d.id === activeDayId)) {
        const fallbackIdx = Math.min(removeIdx, updated.length - 1);
        nextActiveId = updated[fallbackIdx].id;
      }

      set({
        days: updated,
        activeDayId: nextActiveId,
        calculatingDayIds: nextCalc,
        isCalculating: Object.keys(nextCalc).length > 0,
      });
      get().persistState();
      return true;
    },

    updateDayProperty: (dayId, property, value, options = {}) => {
      const updated = get().days.map((d) => (d.id === dayId ? { ...d, [property]: value } : d));
      set({ days: updated });
      get().persistState();
      if (!options?.skipRoute && property === 'includeReturn') {
        get().calculateDayDistances(dayId);
      }
    },

    setDayTotalKmOverride: (dayId, val) => {
      let nextVal = null;
      if (val !== '' && val !== null && val !== undefined) {
        const parsed = parseFloat(val);
        if (!Number.isFinite(parsed) || parsed < 0) {
          return { ok: false, error: 'Day distance override must be a valid non-negative number.' };
        }
        nextVal = Math.round(parsed * 100) / 100;
      }
      set({
        days: get().days.map((d) => (d.id === dayId ? { ...d, manualTotalKmOverride: nextVal } : d)),
      });
      get().persistState();
      return { ok: true };
    },

    setDayLocalSightseeingKm: (dayId, val) => {
      let nextVal = 0;
      if (val !== '' && val !== null && val !== undefined) {
        const parsed = parseFloat(val);
        if (!Number.isFinite(parsed) || parsed < 0) {
          return { ok: false, error: 'Local Sightseeing KM must be a valid non-negative number.' };
        }
        nextVal = Math.round(parsed * 100) / 100;
      }
      set({
        days: get().days.map((d) => (d.id === dayId ? { ...d, local_sightseeing_km: nextVal } : d)),
      });
      get().persistState();
      return { ok: true };
    },

    syncNextDayStartFromHalt: (dayId, options = {}) => {
      const { days } = get();
      const idx = days.findIndex((d) => d.id === dayId);
      if (idx === -1 || idx + 1 >= days.length) return false;
      const current = days[idx];
      const next = days[idx + 1];
      const haltName = current.overnight_halt?.trim();
      const lastStop = current.stops?.[current.stops.length - 1];
      if (!haltName && !lastStop) return false;
      const startName = haltName || lastStop.name;
      const matchesLastStop =
        lastStop &&
        startName.toLowerCase() === String(lastStop.name || '').trim().toLowerCase() &&
        hasValidCoordinates(lastStop);
      const startStop = {
        id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: startName,
        lat: matchesLastStop ? Number(lastStop.lat) : null,
        lng: matchesLastStop ? Number(lastStop.lng) : null,
      };
      const updatedStops = next.stops.length > 0 ? [startStop, ...next.stops.slice(1)] : [startStop];
      set({
        days: days.map((d) => (d.id === next.id ? { ...d, stops: updatedStops } : d)),
      });
      get().persistState();
      if (!options?.skipRoute && updatedStops.length >= 2) {
        get().calculateDayDistances(next.id);
      }
      return true;
    },

    addStopToDay: (dayId, location, options = {}) => {
      const check = validateStopInput(location);
      if (!check.ok) return check;
      const newStop = {
        id: `ds-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: check.name,
        district: check.district,
        state: check.state,
        country: check.country,
        place_id: check.place_id,
        lat: check.lat,
        lng: check.lng,
      };
      const updated = get().days.map((d) =>
        d.id === dayId ? { ...d, stops: [...d.stops, newStop], distanceError: null } : d
      );
      set({ days: updated });
      get().persistState();
      const target = findDayById(updated, dayId);
      if (!options?.skipRoute && target?.stops?.length >= 2) {
        get().calculateDayDistances(dayId);
      }
      return { ok: true };
    },

    updateStopInDay: (dayId, stopId, location, options = {}) => {
      const check = validateStopInput(location);
      if (!check.ok) return check;
      const day = findDayById(get().days, dayId);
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
      const updated = get().days.map((d) => {
        if (d.id !== dayId) return d;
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
              ? `${summary.needsRecalcCount} leg(s) kept their manual distance after an endpoint change — click Recalc or edit KM.`
              : null,
        };
      });
      set({ days: updated });
      get().persistState();
      if (!options?.skipRoute && changed && findDayById(updated, dayId)?.stops?.length >= 2) {
        get().calculateDayDistances(dayId);
      }
      return { ok: true };
    },

    removeStopFromDay: (dayId, stopId, options = {}) => {
      const updated = get().days.map((d) =>
        d.id === dayId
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
      if (!options?.skipRoute) get().calculateDayDistances(dayId);
    },

    reorderStopsInDay: (dayId, fromIdx, toIdx, options = {}) => {
      const updated = get().days.map((d) => {
        if (d.id !== dayId) return d;
        return { ...d, stops: reorderArray(d.stops, fromIdx, toIdx) };
      });
      set({ days: updated });
      get().persistState();
      if (!options?.skipRoute && findDayById(updated, dayId)?.stops?.length >= 2) {
        get().calculateDayDistances(dayId);
      }
    },

    setManualLegKmForDay: (dayId, legKey, value) => {
      const day = findDayById(get().days, dayId);
      if (!day) return { ok: false, error: 'Day not found.' };
      if (value === '' || value === null || value === undefined) {
        set({
          days: get().days.map((d) => {
            if (d.id !== dayId) return d;
            const nextOverrides = { ...(d.manualOverrides || {}) };
            delete nextOverrides[legKey];
            return { ...d, manualOverrides: nextOverrides };
          }),
        });
        get().persistState();
        get().recalculateDayLeg(dayId, legKey);
        return { ok: true };
      }
      const parsed = parseFloat(value);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return { ok: false, error: 'Manual leg distance must be a valid non-negative number.' };
      }
      const km = Math.round(parsed * 100) / 100;
      const dur = Math.round(km * 1.5 * 10) / 10;
      const nowIso = new Date().toISOString();
      set({
        days: get().days.map((d) => {
          if (d.id !== dayId) return d;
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
        }),
      });
      get().persistState();
      return { ok: true };
    },

    recalculateDayLeg: async (dayId, legKey) => {
      const day = findDayById(get().days, dayId);
      if (!day) return;
      const [fromId, toId] = String(legKey || '').split('::');
      const fromStop = day.stops.find((s) => (s.id || s.name) === fromId);
      const toStop = day.stops.find((s) => (s.id || s.name) === toId);
      const targetLeg = (day.legs || []).find((l) => l.leg_key === legKey);
      if (!fromStop || !toStop) {
        get().calculateDayDistances(dayId);
        return;
      }
      if (fromStop.lat == null || fromStop.lng == null || toStop.lat == null || toStop.lng == null) {
        set({
          days: get().days.map((d) =>
            d.id === dayId
              ? {
                  ...d,
                  distanceError: `Cannot auto-calculate "${fromStop.name} → ${toStop.name}" — coordinates missing. Enter manual KM below.`,
                }
              : d
          ),
        });
        return;
      }

      const fullKey = `${dayId}:${legKey}`;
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
            d.id === dayId
              ? {
                  ...d,
                  distanceError:
                    targetLeg?.source === 'MANUAL'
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
          if (d.id !== dayId) return d;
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

    setDayTariffOverrides: (dayId, updates) => {
      set({
        days: get().days.map((d) =>
          d.id === dayId ? { ...d, tariffOverrides: { ...(d.tariffOverrides || {}), ...updates } } : d
        ),
      });
      get().persistState();
    },

    setDayTariffMethod: (dayId, method) => {
      const normalized = normalizeToTwoMethods(method);
      set({
        days: get().days.map((d) => (d.id === dayId ? { ...d, tariffMethodOverride: normalized } : d)),
      });
      get().persistState();
    },

    setDayTripDays: (dayId, val) => {
      const n = Math.max(1, parseInt(val, 10) || 1);
      set({
        days: get().days.map((d) => (d.id === dayId ? { ...d, tripDays: n } : d)),
      });
      get().persistState();
    },

    setDayBataDays: (dayId, val) => {
      const n = val === '' || val === null || val === undefined ? 0 : Math.max(0, parseInt(val, 10) || 0);
      set({
        days: get().days.map((d) => (d.id === dayId ? { ...d, bataDays: n } : d)),
      });
      get().persistState();
    },

    setDayIncludedKmScope: (dayId, scope) => {
      const normalized = scope === 'per_trip' ? 'per_trip' : 'per_day';
      set({
        days: get().days.map((d) => (d.id === dayId ? { ...d, includedKmScope: normalized } : d)),
      });
      get().persistState();
    },

    setDayDriverBataMode: (dayId, mode) => {
      const normalized = mode === 'total' ? 'total' : 'daily';
      set({
        days: get().days.map((d) => (d.id === dayId ? { ...d, driverBataMode: normalized } : d)),
      });
      get().persistState();
    },

    setDayManualBataTotal: (dayId, val) => {
      const n = val === '' || val === null ? 0 : parseFloat(val);
      const clean = Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
      set({
        days: get().days.map((d) => (d.id === dayId ? { ...d, manualDriverBataTotal: clean } : d)),
      });
      get().persistState();
    },

    setDayAdditionalCharges: (dayId, updates) => {
      set({
        days: get().days.map((d) =>
          d.id === dayId
            ? { ...d, additionalCharges: normalizeCharges({ ...d.additionalCharges, ...updates }) }
            : d
        ),
      });
      get().persistState();
    },

    addDayCustomExpense: (dayId, label = '', amount = 0) => {
      const item = {
        id: makeExpenseId(),
        label: String(label || '').trim(),
        amount: Number.isFinite(Number(amount)) && Number(amount) >= 0 ? Number(amount) : 0,
      };
      set({
        days: get().days.map((d) => {
          if (d.id !== dayId) return d;
          const curr = normalizeCharges(d.additionalCharges);
          return { ...d, additionalCharges: { ...curr, custom_expenses: [...curr.custom_expenses, item] } };
        }),
      });
      get().persistState();
    },

    updateDayCustomExpense: (dayId, expId, updates) => {
      set({
        days: get().days.map((d) => {
          if (d.id !== dayId) return d;
          const curr = normalizeCharges(d.additionalCharges);
          return {
            ...d,
            additionalCharges: {
              ...curr,
              custom_expenses: curr.custom_expenses.map((ex) => {
                if (ex.id !== expId) return ex;
                const nextAmt =
                  updates.amount !== undefined
                    ? Number.isFinite(Number(updates.amount)) && Number(updates.amount) >= 0
                      ? Number(updates.amount)
                      : 0
                    : ex.amount;
                return { ...ex, ...updates, amount: nextAmt };
              }),
            },
          };
        }),
      });
      get().persistState();
    },

    removeDayCustomExpense: (dayId, expId) => {
      set({
        days: get().days.map((d) => {
          if (d.id !== dayId) return d;
          const curr = normalizeCharges(d.additionalCharges);
          return {
            ...d,
            additionalCharges: {
              ...curr,
              custom_expenses: curr.custom_expenses.filter((ex) => ex.id !== expId),
            },
          };
        }),
      });
      get().persistState();
    },

    applyPricingToAllDays: (sourceDayId, baseVehicleTariff = null) => {
      const { days } = get();
      const src = findDayById(days, sourceDayId);
      if (!src) return;
      const base = baseVehicleTariff || {};
      const srcOv = src.tariffOverrides || {};
      const method = normalizeToTwoMethods(
        src.tariffMethodOverride || srcOv.tariff_method || base.multi_day_tariff_method || 'day_rent_fuel'
      );
      const sharedOverrides = {
        day_rent: srcOv.day_rent ?? 0,
        included_km: srcOv.included_km ?? 0,
        extra_km_rate: srcOv.extra_km_rate ?? 0,
        km_rate: srcOv.km_rate ?? 0,
        fuel_cost_per_km: srcOv.fuel_cost_per_km ?? 0,
        driver_bata: srcOv.driver_bata ?? 0,
        night_charge: srcOv.night_charge ?? 0,
        discount: srcOv.discount ?? 0,
      };
      const sharedScope = src.includedKmScope === 'per_trip' ? 'per_trip' : 'per_day';
      const sharedBataMode = src.driverBataMode === 'total' ? 'total' : 'daily';
      const sharedManualBata = Number(src.manualDriverBataTotal) || 0;
      const sharedBataDays = src.bataDays;
      set({
        days: days.map((d) => ({
          ...d,
          tariffMethodOverride: method,
          tariffOverrides: { ...(d.tariffOverrides || {}), ...sharedOverrides },
          includedKmScope: sharedScope,
          driverBataMode: sharedBataMode,
          manualDriverBataTotal: sharedManualBata,
          bataDays: sharedBataDays,
        })),
      });
      get().persistState();
    },

    resetDayTariffOverrides: (dayId) => {
      set({
        days: get().days.map((d) =>
          d.id === dayId
            ? {
                ...d,
                tariffOverrides: { ...EMPTY_TARIFF },
                tariffMethodOverride: 'day_rent_fuel',
                tripDays: 1,
                bataDays: 1,
                includedKmScope: 'per_day',
                driverBataMode: 'daily',
                manualDriverBataTotal: 0,
                additionalCharges: normalizeCharges(null),
                legacySubMethod: null,
              }
            : d
        ),
      });
      get().persistState();
    },

    clearSession: () => {
      Object.keys(dayRequestTokens).forEach((k) => {
        dayRequestTokens[k] = (dayRequestTokens[k] || 0) + 1;
        delete dayInFlightSignatures[k];
      });
      safeRemoveItem('session', SESSION_KEY);
      set({
        tourName: '',
        vehicleName: '',
        days: [],
        activeDayId: null,
        isCalculating: false,
        calculatingDayIds: {},
        minBillingDaysOverride: null,
        packageAdditionalCharges: normalizeCharges(null),
        packageNightCharge: 0,
        packageDiscount: 0,
        packageTotalKmOverride: null,
        customer: { ...EMPTY_CUSTOMER },
      });
    },

    loadFromHistory: (snapshot) => {
      const nextDays = Array.isArray(snapshot?.days)
        ? renumberDays(snapshot.days.map(normalizeDay))
        : [];
      set({
        tourName: snapshot.title || '',
        vehicleName: snapshot.vehicleName || '',
        days: nextDays,
        activeDayId: nextDays[0]?.id || null,
        minBillingDaysOverride: snapshot.minBillingDaysOverride ?? null,
        packageAdditionalCharges: normalizeCharges(snapshot.packageAdditionalCharges),
        packageNightCharge: Number(snapshot.packageNightCharge) || 0,
        packageDiscount: Number(snapshot.packageDiscount) || 0,
        packageTotalKmOverride: snapshot.packageTotalKmOverride ?? null,
        customer: { ...EMPTY_CUSTOMER, ...(snapshot.customer || {}) },
      });
      get().persistState();
    },

    calculateDayDistances: async (dayId) => {
      const day = findDayById(get().days, dayId);
      if (!day) return;
      if (day.stops.length < 2) {
        dayRequestTokens[dayId] = (dayRequestTokens[dayId] || 0) + 1;
        delete dayInFlightSignatures[dayId];
        set((state) => {
          const nextCalc = { ...state.calculatingDayIds };
          delete nextCalc[dayId];
          const updated = state.days.map((d) =>
            d.id === dayId
              ? {
                  ...d,
                  legs: [],
                  actual_km: 0,
                  duration_min: 0,
                  hasRoutingError: false,
                  distanceError: null,
                  routeSource: '',
                }
              : d
          );
          return { days: updated, calculatingDayIds: nextCalc, isCalculating: Object.keys(nextCalc).length > 0 };
        });
        get().persistState();
        return;
      }

      const signature = buildDayRouteSignature(day);
      if (get().calculatingDayIds?.[dayId] && dayInFlightSignatures[dayId] === signature) {
        return;
      }
      dayInFlightSignatures[dayId] = signature;
      const token = (dayRequestTokens[dayId] || 0) + 1;
      dayRequestTokens[dayId] = token;
      const prevLegs = day.legs || [];
      set((state) => {
        const nextCalc = { ...state.calculatingDayIds, [dayId]: true };
        return { calculatingDayIds: nextCalc, isCalculating: Object.keys(nextCalc).length > 0 };
      });

      const buildDayError = (failedCount, preservedCount, needsRecalcCount) => {
        if (needsRecalcCount > 0 && failedCount === 0 && preservedCount === 0) {
          return `${needsRecalcCount} leg(s) kept their manual distance after an endpoint change — click Recalc or edit KM.`;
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
        if (dayRequestTokens[dayId] !== token) return;
        delete dayInFlightSignatures[dayId];
        // Guard: day might have been deleted while request was in flight.
        if (!findDayById(get().days, dayId)) {
          set((state) => {
            const nextCalc = { ...state.calculatingDayIds };
            delete nextCalc[dayId];
            return { calculatingDayIds: nextCalc, isCalculating: Object.keys(nextCalc).length > 0 };
          });
          return;
        }
        const merged = mergeLegsPreservingValid(prevLegs, rawLegs, day.manualOverrides || {});
        const errText = buildDayError(merged.failedCount, merged.preservedCount, merged.needsRecalcCount);
        set((state) => {
          const nextCalc = { ...state.calculatingDayIds };
          delete nextCalc[dayId];
          const updated = state.days.map((d) =>
            d.id === dayId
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
          // fall through to direct client OSRM
        }
      }

      const pairs = buildRoutePairs(day.stops, Boolean(day.includeReturn));
      const legs = [];
      const nowIso = new Date().toISOString();

      for (const pair of pairs) {
        if (dayRequestTokens[dayId] !== token) return;
        const legKey = makeLegKey(pair.from, pair.to);
        const ov = day.manualOverrides || {};
        if (Object.prototype.hasOwnProperty.call(ov, legKey)) {
          const km = Number(ov[legKey]);
          const dur = Math.round(km * 1.5 * 10) / 10;
          legs.push({
            from: pair.from.name,
            to: pair.to.name,
            from_lat: pair.from.lat ?? null,
            from_lng: pair.from.lng ?? null,
            to_lat: pair.to.lat ?? null,
            to_lng: pair.to.lng ?? null,
            leg_key: legKey,
            leg_index: pair.legIndex,
            distance_km: km,
            duration_min: dur,
            source: 'MANUAL',
            calculation_status: 'MANUAL',
            last_updated: nowIso,
            success: true,
            error: '',
          });
          continue;
        }
        if (pair.from.lat == null || pair.from.lng == null || pair.to.lat == null || pair.to.lng == null) {
          legs.push({
            from: pair.from.name,
            to: pair.to.name,
            from_lat: pair.from.lat ?? null,
            from_lng: pair.from.lng ?? null,
            to_lat: pair.to.lat ?? null,
            to_lng: pair.to.lng ?? null,
            leg_key: legKey,
            leg_index: pair.legIndex,
            distance_km: 0,
            duration_min: 0,
            source: 'UNAVAILABLE',
            calculation_status: 'UNAVAILABLE',
            last_updated: nowIso,
            success: false,
            error: 'Missing coordinates. Enter manual km.',
          });
          continue;
        }
        const res = await directOsrmRoadDistance(pair.from.lat, pair.from.lng, pair.to.lat, pair.to.lng);
        if (res && res.success) {
          legs.push({
            from: pair.from.name,
            to: pair.to.name,
            from_lat: pair.from.lat,
            from_lng: pair.from.lng,
            to_lat: pair.to.lat,
            to_lng: pair.to.lng,
            leg_key: legKey,
            leg_index: pair.legIndex,
            distance_km: res.distance_km,
            duration_min: res.duration_min,
            source: res.source || 'LIVE',
            calculation_status: 'CALCULATED',
            last_updated: nowIso,
            success: true,
            error: '',
          });
        } else {
          legs.push({
            from: pair.from.name,
            to: pair.to.name,
            from_lat: pair.from.lat,
            from_lng: pair.from.lng,
            to_lat: pair.to.lat,
            to_lng: pair.to.lng,
            leg_key: legKey,
            leg_index: pair.legIndex,
            distance_km: 0,
            duration_min: 0,
            source: 'UNAVAILABLE',
            calculation_status: 'UNAVAILABLE',
            last_updated: nowIso,
            success: false,
            error: 'Routing unavailable. Enter manual km.',
          });
        }
      }

      applyMerged(legs);
    },

    calculateAllDaysDistances: async () => {
      const ids = get().days.map((d) => d.id);
      for (const id of ids) {
        await get().calculateDayDistances(id);
      }
    },

    getTourTotals: (vehicleTariff, fallbackVehicleName = '') => {
      const {
        days,
        vehicleName,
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
        // Local Sightseeing is a strictly separate module — NEVER auto-add sightseeing KM into Multi-Day tours.
        return {
          ...day,
          vehicle_name: day.vehicleNameOverride?.trim() || vehicleName.trim() || fallbackVehicleName || '',
          calculated_km: routeKm,
          actual_km: hasDayOverride ? Number(day.manualTotalKmOverride) : routeKm,
          local_sightseeing_km: 0,
          is_day_km_overridden: hasDayOverride,
          trip_days: Math.max(1, parseInt(day.tripDays, 10) || 1),
          bata_days:
            day.bataDays !== undefined && day.bataDays !== null
              ? Math.max(0, parseInt(day.bataDays, 10) || 0)
              : Math.max(1, parseInt(day.tripDays, 10) || 1),
          tariff_method: normalizeToTwoMethods(
            day.tariffMethodOverride || ov.tariff_method || base.multi_day_tariff_method || 'day_rent_fuel'
          ),
          day_rent: ov.day_rent ?? 0,
          included_km: 0,
          included_km_scope: 'per_day',
          extra_km_rate: 0,
          km_rate: ov.km_rate ?? 0,
          min_km_per_day: 0,
          fuel_cost_per_km: ov.fuel_cost_per_km ?? 0,
          driver_bata: ov.driver_bata ?? 0,
          driver_bata_mode: day.driverBataMode === 'total' ? 'total' : 'daily',
          manual_driver_bata_total: Number(day.manualDriverBataTotal) || 0,
          additional_charges: normalizeCharges(day.additionalCharges),
          night_charge: ov.night_charge ?? 0,
          discount: ov.discount ?? 0,
          custom_base_fee: 0,
          legacy_sub_method: day.legacySubMethod ?? null,
        };
      });
      const minDays = minBillingDaysOverride ?? base.min_billing_days ?? 1;
      return calculateMultiDayTour(
        dayConfigs,
        minDays,
        normalizeCharges(packageAdditionalCharges),
        packageNightCharge,
        packageDiscount,
        packageTotalKmOverride
      );
    },
  };
});
