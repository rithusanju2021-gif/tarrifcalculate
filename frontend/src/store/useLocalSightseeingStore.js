import { create } from 'zustand';
import apiClient, { directOsrmRoadDistance } from '../services/apiClient';
import { calculateTripTariff, normalizeToTwoMethods } from './pricingEngine';
import { safeGetItem, safeSetItem, safeRemoveItem } from '../services/storageService';
import {
  makeLegKey,
  reorderArray,
  buildRoutePairs,
  validateStopInput,
  pruneOverridesForStop,
  markLegsNeedingRecalcForStop,
  recomputeLegSummary,
  mergeLegsPreservingValid,
} from '../utils/itinerary';

const SESSION_KEY = 'rtt_local_sightseeing_v1';

const EMPTY_CUSTOMER = {
  name: '',
  phone: '',
  email: '',
  pickup_date: '',
  pickup_time: '',
  passengers: '',
  pickup_address: '',
  notes: '',
};

export const EMPTY_SIGHTSEEING_CHARGES = {
  toll: 0,
  parking: 0,
  permit: 0,
  additional: 0,
  other: 0,
  other_label: 'Other Expenses',
  custom_expenses: [],
};

const ZERO_RATES = {
  km_rate: 0,
  day_rent: 0,
  fuel_cost_per_km: 0,
  driver_bata: 0,
  night_charge: 0,
  discount: 0,
};

function makeId(prefix = 'ls') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeCharges(raw) {
  return {
    ...EMPTY_SIGHTSEEING_CHARGES,
    ...(raw || {}),
    custom_expenses: Array.isArray(raw?.custom_expenses) ? raw.custom_expenses : [],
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

let lsRequestToken = 0;

export const useLocalSightseeingStore = create((set, get) => {
  const saved = loadSession();

  return {
    tripName: saved?.tripName || '',
    vehicleName: saved?.vehicleName || '',
    stops: Array.isArray(saved?.stops) ? saved.stops : [],
    includeReturn: Boolean(saved?.includeReturn),
    manualOverrides: saved?.manualOverrides || {},
    manualTotalKmOverride: saved?.manualTotalKmOverride ?? null,
    legs: Array.isArray(saved?.legs) ? saved.legs : [],
    totalKm: Number(saved?.totalKm) || 0,
    totalDurationMin: Number(saved?.totalDurationMin) || 0,
    routeSource: saved?.routeSource || '',
    hasRoutingError: Boolean(saved?.hasRoutingError),
    isCalculatingDistance: false,
    recalculatingLegKey: null,
    distanceError: null,
    tariffMethod: saved?.tariffMethod ? normalizeToTwoMethods(saved.tariffMethod) : 'km_wise',
    rates: { ...ZERO_RATES, ...(saved?.rates || {}) },
    tripDays: Math.max(1, parseInt(saved?.tripDays, 10) || 1),
    bataDays:
      saved?.bataDays !== undefined && saved?.bataDays !== null
        ? Math.max(0, parseInt(saved.bataDays, 10) || 0)
        : 1,
    driverBataMode: saved?.driverBataMode === 'total' ? 'total' : 'daily',
    manualDriverBataTotal: Number(saved?.manualDriverBataTotal) || 0,
    additionalCharges: normalizeCharges(saved?.additionalCharges),
    customer: { ...EMPTY_CUSTOMER, ...(saved?.customer || {}) },

    persistState: () => {
      const s = get();
      safeSetItem(
        'session',
        SESSION_KEY,
        JSON.stringify({
          tripName: s.tripName,
          vehicleName: s.vehicleName,
          stops: s.stops,
          includeReturn: s.includeReturn,
          manualOverrides: s.manualOverrides,
          manualTotalKmOverride: s.manualTotalKmOverride,
          legs: s.legs,
          totalKm: s.totalKm,
          totalDurationMin: s.totalDurationMin,
          routeSource: s.routeSource,
          hasRoutingError: s.hasRoutingError,
          tariffMethod: s.tariffMethod,
          rates: s.rates,
          tripDays: s.tripDays,
          bataDays: s.bataDays,
          driverBataMode: s.driverBataMode,
          manualDriverBataTotal: s.manualDriverBataTotal,
          additionalCharges: s.additionalCharges,
          customer: s.customer,
        })
      );
    },

    setTripName: (tripName) => { set({ tripName }); get().persistState(); },
    setVehicleName: (vehicleName) => { set({ vehicleName }); get().persistState(); },
    setCustomerField: (field, value) => {
      set({ customer: { ...get().customer, [field]: value } });
      get().persistState();
    },

    setIncludeReturn: (includeReturn, options = {}) => {
      set({ includeReturn });
      get().persistState();
      if (!options?.skipRoute && get().stops.length >= 2) get().calculateDistances();
    },

    setTariffMethod: (method) => {
      set({ tariffMethod: normalizeToTwoMethods(method) });
      get().persistState();
    },

    setRates: (updates) => {
      set({ rates: { ...get().rates, ...updates } });
      get().persistState();
    },

    setTripDays: (val) => {
      set({ tripDays: Math.max(1, parseInt(val, 10) || 1) });
      get().persistState();
    },

    setBataDays: (val) => {
      set({ bataDays: val === '' || val === null ? 0 : Math.max(0, parseInt(val, 10) || 0) });
      get().persistState();
    },

    setDriverBataMode: (mode) => {
      set({ driverBataMode: mode === 'total' ? 'total' : 'daily' });
      get().persistState();
    },

    setManualDriverBataTotal: (val) => {
      const n = val === '' || val === null ? 0 : parseFloat(val);
      set({ manualDriverBataTotal: Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0 });
      get().persistState();
    },

    setAdditionalCharges: (updates) => {
      set({ additionalCharges: normalizeCharges({ ...get().additionalCharges, ...updates }) });
      get().persistState();
    },

    addCustomExpense: (label = '', amount = 0) => {
      const curr = normalizeCharges(get().additionalCharges);
      const item = {
        id: makeId('lsexp'),
        label: String(label || '').trim(),
        amount: Number.isFinite(Number(amount)) && Number(amount) >= 0 ? Number(amount) : 0,
      };
      set({ additionalCharges: { ...curr, custom_expenses: [...curr.custom_expenses, item] } });
      get().persistState();
    },

    updateCustomExpense: (expId, updates) => {
      const curr = normalizeCharges(get().additionalCharges);
      set({
        additionalCharges: {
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

    removeCustomExpense: (expId) => {
      const curr = normalizeCharges(get().additionalCharges);
      set({
        additionalCharges: {
          ...curr,
          custom_expenses: curr.custom_expenses.filter((item) => item.id !== expId),
        },
      });
      get().persistState();
    },

    setManualTotalKmOverride: (val) => {
      if (val === '' || val === null || val === undefined) {
        set({ manualTotalKmOverride: null });
        get().persistState();
        return { ok: true };
      }
      const parsed = parseFloat(val);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return { ok: false, error: 'Local sightseeing KM must be a valid non-negative number.' };
      }
      set({ manualTotalKmOverride: Math.round(parsed * 100) / 100 });
      get().persistState();
      return { ok: true };
    },

    clearManualTotalKmOverride: () => {
      set({ manualTotalKmOverride: null });
      get().persistState();
    },

    resetTariffRates: () => {
      set({
        tariffMethod: 'km_wise',
        rates: { ...ZERO_RATES },
        tripDays: 1,
        bataDays: 1,
        driverBataMode: 'daily',
        manualDriverBataTotal: 0,
      });
      get().persistState();
    },

    addStop: (location, options = {}) => {
      const check = validateStopInput(location);
      if (!check.ok) return check;
      const newStop = {
        id: makeId('lsstop'),
        name: check.name,
        district: check.district,
        state: check.state,
        country: check.country,
        place_id: check.place_id,
        lat: check.lat,
        lng: check.lng,
      };
      set({ stops: [...get().stops, newStop], distanceError: null });
      get().persistState();
      if (!options?.skipRoute && get().stops.length >= 2) get().calculateDistances();
      return { ok: true };
    },

    updateStop: (stopId, location, options = {}) => {
      const check = validateStopInput(location);
      if (!check.ok) return check;
      const existing = get().stops.find((s) => s.id === stopId);
      if (!existing) return { ok: false, error: 'Stop not found.' };
      const changed = existing.name !== check.name || existing.lat !== check.lat || existing.lng !== check.lng;
      const updatedStop = { ...existing, name: check.name, district: check.district, state: check.state, country: check.country, place_id: check.place_id, lat: check.lat, lng: check.lng };
      const stops = get().stops.map((s) => (s.id === stopId ? updatedStop : s));
      const markedLegs = changed
        ? markLegsNeedingRecalcForStop(get().legs, stopId, updatedStop, get().manualOverrides)
        : get().legs;
      const summary = recomputeLegSummary(markedLegs);
      set({
        stops,
        legs: summary.legs,
        totalKm: summary.totalKm,
        totalDurationMin: summary.totalDurationMin,
        routeSource: summary.routeSource,
        hasRoutingError: summary.hasRoutingError,
        distanceError: null,
      });
      get().persistState();
      if (!options?.skipRoute && changed && stops.length >= 2) get().calculateDistances();
      return { ok: true };
    },

    removeStop: (stopId, options = {}) => {
      const filtered = get().stops.filter((s) => s.id !== stopId);
      const nextOverrides = pruneOverridesForStop(get().manualOverrides, stopId);
      set({ stops: filtered, manualOverrides: nextOverrides, distanceError: null });
      get().persistState();
      if (!options?.skipRoute && filtered.length >= 2) {
        get().calculateDistances();
      } else if (filtered.length < 2) {
        lsRequestToken += 1;
        set({ legs: [], totalKm: 0, totalDurationMin: 0, routeSource: '', hasRoutingError: false, isCalculatingDistance: false });
        get().persistState();
      }
    },

    reorderStops: (fromIdx, toIdx, options = {}) => {
      const list = reorderArray(get().stops, fromIdx, toIdx);
      set({ stops: list });
      get().persistState();
      if (!options?.skipRoute && list.length >= 2) get().calculateDistances();
    },

    resetRoute: () => {
      lsRequestToken += 1;
      set({
        stops: [],
        includeReturn: false,
        manualOverrides: {},
        manualTotalKmOverride: null,
        legs: [],
        totalKm: 0,
        totalDurationMin: 0,
        routeSource: '',
        hasRoutingError: false,
        isCalculatingDistance: false,
        distanceError: null,
      });
      get().persistState();
    },

    setManualLegKm: (legKey, value) => {
      const next = { ...get().manualOverrides };
      if (value === '' || value === null || value === undefined) {
        delete next[legKey];
        set({ manualOverrides: next });
        get().persistState();
        get().recalculateLeg(legKey);
        return { ok: true };
      }
      const parsed = parseFloat(value);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return { ok: false, error: 'Manual leg distance must be a valid non-negative number.' };
      }
      const km = Math.round(parsed * 100) / 100;
      next[legKey] = km;
      const nowIso = new Date().toISOString();
      const updatedLegs = get().legs.map((leg) =>
        leg.leg_key === legKey
          ? { ...leg, distance_km: km, duration_min: Math.round(km * 1.5 * 10) / 10, source: 'MANUAL', success: true, error: '', needs_recalculation: false, calculation_status: 'MANUAL', last_updated: nowIso }
          : leg
      );
      const summary = recomputeLegSummary(updatedLegs);
      set({ manualOverrides: next, legs: summary.legs, totalKm: summary.totalKm, totalDurationMin: summary.totalDurationMin, routeSource: summary.routeSource, hasRoutingError: summary.hasRoutingError, distanceError: null });
      get().persistState();
      return { ok: true };
    },

    recalculateLeg: async (legKey) => {
      const { stops, manualOverrides } = get();
      const [fromId, toId] = String(legKey || '').split('::');
      const fromStop = stops.find((s) => (s.id || s.name) === fromId);
      const toStop = stops.find((s) => (s.id || s.name) === toId);
      if (!fromStop || !toStop) return get().calculateDistances();
      if (fromStop.lat == null || fromStop.lng == null || toStop.lat == null || toStop.lng == null) {
        set({ distanceError: `Coordinates missing for "${fromStop.name} → ${toStop.name}". Enter manual KM.` });
        return;
      }
      set({ recalculatingLegKey: legKey, distanceError: null });
      let res = null;
      try {
        const resp = await apiClient.post('/routing/leg', { lat1: fromStop.lat, lng1: fromStop.lng, lat2: toStop.lat, lng2: toStop.lng, origin_name: fromStop.name, dest_name: toStop.name });
        if (resp.data?.success) res = resp.data;
      } catch {
        // fallback below
      }
      if (!res) res = await directOsrmRoadDistance(fromStop.lat, fromStop.lng, toStop.lat, toStop.lng);
      if (!res || !res.success) {
        set({ recalculatingLegKey: null, distanceError: `Could not calculate "${fromStop.name} → ${toStop.name}". Enter manual KM.` });
        return;
      }
      const nextOverrides = { ...manualOverrides };
      delete nextOverrides[legKey];
      const nowIso = new Date().toISOString();
      const updatedLegs = get().legs.map((leg) =>
        leg.leg_key === legKey
          ? { ...leg, distance_km: res.distance_km, duration_min: res.duration_min, source: res.source || 'LIVE', success: true, error: '', needs_recalculation: false, calculation_status: 'CALCULATED', last_updated: nowIso }
          : leg
      );
      const summary = recomputeLegSummary(updatedLegs);
      set({ manualOverrides: nextOverrides, legs: summary.legs, totalKm: summary.totalKm, totalDurationMin: summary.totalDurationMin, routeSource: summary.routeSource, hasRoutingError: summary.hasRoutingError, recalculatingLegKey: null });
      get().persistState();
    },

    calculateDistances: async () => {
      const { stops, includeReturn, manualOverrides } = get();
      if (stops.length < 2) {
        set({ legs: [], totalKm: 0, totalDurationMin: 0, routeSource: '', hasRoutingError: false, distanceError: null, isCalculatingDistance: false });
        return;
      }
      const token = ++lsRequestToken;
      const prevLegs = get().legs;
      set({ isCalculatingDistance: true, distanceError: null });

      if (stops.length <= 30) {
        try {
          const resp = await apiClient.post('/routing/multi', { stops, include_return: includeReturn, manual_overrides: manualOverrides });
          if (token !== lsRequestToken) return;
          if (resp.data && Array.isArray(resp.data.legs)) {
            const merged = mergeLegsPreservingValid(prevLegs, resp.data.legs, manualOverrides);
            set({
              legs: merged.legs,
              totalKm: merged.totalKm,
              totalDurationMin: merged.totalDurationMin,
              routeSource: merged.routeSource,
              hasRoutingError: merged.hasRoutingError,
              distanceError: merged.failedCount > 0 ? `${merged.failedCount} leg(s) unavailable from OSRM. Enter manual KM below.` : null,
              isCalculatingDistance: false,
            });
            get().persistState();
            return;
          }
        } catch {
          // fallback to direct OSRM
        }
      }

      const pairs = buildRoutePairs(stops, includeReturn);
      const out = [];
      const nowIso = new Date().toISOString();
      for (const pair of pairs) {
        if (token !== lsRequestToken) return;
        const legKey = makeLegKey(pair.from, pair.to);
        if (Object.prototype.hasOwnProperty.call(manualOverrides, legKey)) {
          const km = Number(manualOverrides[legKey]);
          out.push({ from: pair.from.name, to: pair.to.name, leg_key: legKey, leg_index: pair.legIndex, distance_km: km, duration_min: Math.round(km * 1.5 * 10) / 10, source: 'MANUAL', calculation_status: 'MANUAL', last_updated: nowIso, success: true, error: '' });
          continue;
        }
        if (pair.from.lat == null || pair.from.lng == null || pair.to.lat == null || pair.to.lng == null) {
          out.push({ from: pair.from.name, to: pair.to.name, leg_key: legKey, leg_index: pair.legIndex, distance_km: 0, duration_min: 0, source: 'UNAVAILABLE', calculation_status: 'UNAVAILABLE', last_updated: nowIso, success: false, error: 'Missing coordinates. Enter manual KM.' });
          continue;
        }
        const res = await directOsrmRoadDistance(pair.from.lat, pair.from.lng, pair.to.lat, pair.to.lng);
        if (res?.success) {
          out.push({ from: pair.from.name, to: pair.to.name, leg_key: legKey, leg_index: pair.legIndex, distance_km: res.distance_km, duration_min: res.duration_min, source: res.source || 'LIVE', calculation_status: 'CALCULATED', last_updated: nowIso, success: true, error: '' });
        } else {
          out.push({ from: pair.from.name, to: pair.to.name, leg_key: legKey, leg_index: pair.legIndex, distance_km: 0, duration_min: 0, source: 'UNAVAILABLE', calculation_status: 'UNAVAILABLE', last_updated: nowIso, success: false, error: 'Routing unavailable. Enter manual KM.' });
        }
      }
      const merged = mergeLegsPreservingValid(prevLegs, out, manualOverrides);
      set({
        legs: merged.legs,
        totalKm: merged.totalKm,
        totalDurationMin: merged.totalDurationMin,
        routeSource: merged.routeSource,
        hasRoutingError: merged.hasRoutingError,
        distanceError: merged.failedCount > 0 ? `${merged.failedCount} leg(s) unavailable from OSRM. Enter manual KM below.` : null,
        isCalculatingDistance: false,
      });
      get().persistState();
    },

    clearSession: () => {
      lsRequestToken += 1;
      safeRemoveItem('session', SESSION_KEY);
      set({
        tripName: '',
        vehicleName: '',
        stops: [],
        includeReturn: false,
        manualOverrides: {},
        manualTotalKmOverride: null,
        legs: [],
        totalKm: 0,
        totalDurationMin: 0,
        routeSource: '',
        hasRoutingError: false,
        isCalculatingDistance: false,
        distanceError: null,
        tariffMethod: 'km_wise',
        rates: { ...ZERO_RATES },
        tripDays: 1,
        bataDays: 1,
        driverBataMode: 'daily',
        manualDriverBataTotal: 0,
        additionalCharges: normalizeCharges(null),
        customer: { ...EMPTY_CUSTOMER },
      });
    },

    loadFromHistory: (snapshot) => {
      set({
        tripName: snapshot.title || '',
        vehicleName: snapshot.vehicleName || '',
        stops: Array.isArray(snapshot.stops) ? snapshot.stops : [],
        includeReturn: Boolean(snapshot.includeReturn),
        manualOverrides: snapshot.manualOverrides || {},
        manualTotalKmOverride: snapshot.manualTotalKmOverride ?? null,
        legs: Array.isArray(snapshot.legs) ? snapshot.legs : [],
        totalKm: Number(snapshot.totalKm) || 0,
        totalDurationMin: Number(snapshot.totalDurationMin) || 0,
        routeSource: snapshot.routeSource || '',
        hasRoutingError: Boolean(snapshot.hasRoutingError),
        tariffMethod: normalizeToTwoMethods(snapshot.tariffMethod || 'km_wise'),
        rates: { ...ZERO_RATES, ...(snapshot.rates || {}) },
        tripDays: Math.max(1, parseInt(snapshot.tripDays, 10) || 1),
        bataDays:
          snapshot.bataDays !== undefined && snapshot.bataDays !== null
            ? Math.max(0, parseInt(snapshot.bataDays, 10) || 0)
            : 1,
        driverBataMode: snapshot.driverBataMode === 'total' ? 'total' : 'daily',
        manualDriverBataTotal: Number(snapshot.manualDriverBataTotal) || 0,
        additionalCharges: normalizeCharges(snapshot.additionalCharges),
        customer: { ...EMPTY_CUSTOMER, ...(snapshot.customer || {}) },
      });
      get().persistState();
    },

    getCalculation: () => {
      const s = get();
      const isTotalOverridden =
        s.manualTotalKmOverride !== null &&
        s.manualTotalKmOverride !== undefined &&
        s.manualTotalKmOverride !== '';
      const finalKm = isTotalOverridden ? Number(s.manualTotalKmOverride) : Number(s.totalKm) || 0;
      const config = {
        tariff_method: s.tariffMethod,
        trip_days: s.tripDays,
        bata_days: s.bataDays,
        min_billing_days: 1,
        km_rate: Number(s.rates.km_rate) || 0,
        day_rent: Number(s.rates.day_rent) || 0,
        fuel_cost_per_km: Number(s.rates.fuel_cost_per_km) || 0,
        driver_bata: Number(s.rates.driver_bata) || 0,
        driver_bata_mode: s.driverBataMode,
        manual_driver_bata_total: Number(s.manualDriverBataTotal) || 0,
        night_charge: Number(s.rates.night_charge) || 0,
        discount: Number(s.rates.discount) || 0,
      };
      const result = calculateTripTariff({
        ...config,
        actual_km: finalKm,
        local_sightseeing_km: 0,
        additional_charges: normalizeCharges(s.additionalCharges),
        vehicle_name: s.vehicleName.trim() || 'Vehicle',
      });
      return { config, result, finalKm, isTotalOverridden };
    },
  };
});
