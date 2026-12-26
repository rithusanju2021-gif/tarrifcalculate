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

const SESSION_KEY = 'rtt_oneday_session_v2';

export const MADURAI_RAMESWARAM_PRESET = {
  tripName: 'Madurai – Rameswaram – Dhanushkodi – Pamban Bridge',
  stops: [
    { id: 's-madurai', name: 'Madurai', lat: 9.9252, lng: 78.1198 },
    { id: 's-rameswaram', name: 'Rameswaram', lat: 9.2876, lng: 79.3129 },
    { id: 's-dhanushkodi', name: 'Dhanushkodi', lat: 9.1772, lng: 79.4184 },
    { id: 's-pamban', name: 'Pamban Bridge', lat: 9.2827, lng: 79.2179 },
  ],
  includeReturn: true,
};

export const CHENNAI_HERITAGE_PRESET = {
  tripName: 'Chennai – Mahabalipuram – Kanchipuram Heritage Tour',
  stops: [
    { id: 's-chn', name: 'Chennai', lat: 13.0827, lng: 80.2707 },
    { id: 's-mbl', name: 'Mahabalipuram', lat: 12.6269, lng: 80.1927 },
    { id: 's-knc', name: 'Kanchipuram', lat: 12.8342, lng: 79.7036 },
  ],
  includeReturn: true,
};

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

// Monotonic request token + in-flight signature prevents duplicate or stale routing responses
let oneDayRequestToken = 0;
let inFlightOneDaySignature = '';

function buildRouteSignature(stops = [], includeReturn = false, manualOverrides = {}) {
  return JSON.stringify({
    s: stops.map((st) => [st.id || '', st.name || '', st.lat ?? null, st.lng ?? null]),
    r: Boolean(includeReturn),
    m: manualOverrides || {},
  });
}

export const D2D_QUICK_ROUTES = [
  { label: 'Madurai → Chennai', tripName: 'Madurai to Chennai', stops: [{ id: 'd2d-mdu', name: 'Madurai', lat: 9.9252, lng: 78.1198 }, { id: 'd2d-maa', name: 'Chennai', lat: 13.0827, lng: 80.2707 }] },
  { label: 'Madurai → Rameswaram', tripName: 'Madurai to Rameswaram', stops: [{ id: 'd2d-mdu2', name: 'Madurai', lat: 9.9252, lng: 78.1198 }, { id: 'd2d-rmm', name: 'Rameswaram', lat: 9.2876, lng: 79.3129 }] },
  { label: 'Madurai → Kanyakumari', tripName: 'Madurai to Kanyakumari', stops: [{ id: 'd2d-mdu3', name: 'Madurai', lat: 9.9252, lng: 78.1198 }, { id: 'd2d-kk', name: 'Kanyakumari', lat: 8.0883, lng: 77.5385 }] },
  { label: 'Madurai → Coimbatore', tripName: 'Madurai to Coimbatore', stops: [{ id: 'd2d-mdu4', name: 'Madurai', lat: 9.9252, lng: 78.1198 }, { id: 'd2d-cbe', name: 'Coimbatore', lat: 11.0168, lng: 76.9558 }] },
  { label: 'Rameswaram → Kanyakumari', tripName: 'Rameswaram to Kanyakumari', stops: [{ id: 'd2d-rmm2', name: 'Rameswaram', lat: 9.2876, lng: 79.3129 }, { id: 'd2d-kk2', name: 'Kanyakumari', lat: 8.0883, lng: 77.5385 }] },
  { label: 'Chennai → Bengaluru', tripName: 'Chennai to Bengaluru', stops: [{ id: 'd2d-maa2', name: 'Chennai', lat: 13.0827, lng: 80.2707 }, { id: 'd2d-blr', name: 'Bengaluru', lat: 12.9716, lng: 77.5946 }] },
];

export function resolveDistanceMode({ legs = [], manualOverrides = {}, manualTotalKmOverride = null }) {
  if (manualTotalKmOverride !== null && manualTotalKmOverride !== undefined && manualTotalKmOverride !== '') {
    return 'TOTAL_OVERRIDE';
  }
  const hasManualLegs = Object.keys(manualOverrides || {}).length > 0;
  const hasAutoLegs = (legs || []).some((l) => l.success && (l.source === 'LIVE' || l.source === 'CACHED'));
  if (hasManualLegs && hasAutoLegs) return 'MIXED';
  if (hasManualLegs) return 'MANUAL';
  return 'AUTO';
}

export const useOneDayStore = create((set, get) => {
  const saved = loadSession();

  return {
    tripName: saved?.tripName || MADURAI_RAMESWARAM_PRESET.tripName,
    stops: saved?.stops || MADURAI_RAMESWARAM_PRESET.stops,
    includeReturn: saved?.includeReturn !== undefined ? saved.includeReturn : true,
    manualOverrides: saved?.manualOverrides || {},
    manualTotalKmOverride: saved?.manualTotalKmOverride ?? null,
    localSightseeingKm: Number(saved?.localSightseeingKm) || 0,
    autoTotalKm: saved?.autoTotalKm || 0,
    legs: saved?.legs || [],
    totalKm: saved?.totalKm || 0,
    totalDurationMin: saved?.totalDurationMin || 0,
    routeSource: saved?.routeSource || '',
    hasRoutingError: saved?.hasRoutingError || false,
    isCalculatingDistance: false,
    recalculatingLegKey: null,
    distanceError: null,
    tariffOverrides: saved?.tariffOverrides || null,
    tariffMethodOverride: saved?.tariffMethodOverride || null,
    tripDays: Math.max(1, parseInt(saved?.tripDays, 10) || 1),
    driverBataMode: saved?.driverBataMode === 'total' ? 'total' : 'daily',
    manualDriverBataTotal: Number(saved?.manualDriverBataTotal) || 0,
    legacySubMethod: saved?.legacySubMethod ?? null,
    additionalCharges: { ...EMPTY_CHARGES, ...(saved?.additionalCharges || {}) },
    nightCharge: saved?.nightCharge ?? 0,
    discount: saved?.discount ?? 0,
    customer: saved?.customer || EMPTY_CUSTOMER,

    persistState: () => {
      const s = get();
      safeSetItem(
        'session',
        SESSION_KEY,
        JSON.stringify({
          tripName: s.tripName,
          stops: s.stops,
          includeReturn: s.includeReturn,
          manualOverrides: s.manualOverrides,
          manualTotalKmOverride: s.manualTotalKmOverride,
          localSightseeingKm: s.localSightseeingKm,
          autoTotalKm: s.autoTotalKm,
          legs: s.legs,
          totalKm: s.totalKm,
          totalDurationMin: s.totalDurationMin,
          routeSource: s.routeSource,
          hasRoutingError: s.hasRoutingError,
          tariffOverrides: s.tariffOverrides,
          tariffMethodOverride: s.tariffMethodOverride,
          tripDays: s.tripDays,
          driverBataMode: s.driverBataMode,
          manualDriverBataTotal: s.manualDriverBataTotal,
          legacySubMethod: s.legacySubMethod,
          additionalCharges: s.additionalCharges,
          nightCharge: s.nightCharge,
          discount: s.discount,
          customer: s.customer,
        })
      );
    },

    setTripName: (tripName) => {
      set({ tripName });
      get().persistState();
    },

    setIncludeReturn: (includeReturn) => {
      set({ includeReturn });
      get().persistState();
      get().calculateDistances();
    },

    setCustomerField: (field, value) => {
      set({ customer: { ...get().customer, [field]: value } });
      get().persistState();
    },

    setAdditionalCharges: (updates) => {
      set({ additionalCharges: { ...get().additionalCharges, ...updates } });
      get().persistState();
    },

    setNightCharge: (val) => {
      const n = val === '' || val === null ? 0 : parseFloat(val);
      set({ nightCharge: Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0 });
      get().persistState();
    },

    setDiscount: (val) => {
      const n = val === '' || val === null ? 0 : parseFloat(val);
      set({ discount: Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0 });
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
        return { ok: false, error: 'Total journey distance must be a valid non-negative number.' };
      }
      set({ manualTotalKmOverride: Math.round(parsed * 100) / 100 });
      get().persistState();
      return { ok: true };
    },

    clearManualTotalKmOverride: () => {
      set({ manualTotalKmOverride: null });
      get().persistState();
    },

    setLocalSightseeingKm: (val) => {
      if (val === '' || val === null || val === undefined) {
        set({ localSightseeingKm: 0 });
        get().persistState();
        return { ok: true };
      }
      const parsed = parseFloat(val);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return { ok: false, error: 'Local Sightseeing KM must be a valid non-negative number.' };
      }
      set({ localSightseeingKm: Math.round(parsed * 100) / 100 });
      get().persistState();
      return { ok: true };
    },

    setTariffOverrides: (updates) => {
      set({ tariffOverrides: { ...(get().tariffOverrides || {}), ...updates } });
      get().persistState();
    },

    setTariffMethodOverride: (method) => {
      set({ tariffMethodOverride: normalizeToTwoMethods(method) });
      get().persistState();
    },

    setTripDays: (val) => {
      const n = Math.max(1, parseInt(val, 10) || 1);
      set({ tripDays: n });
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

    setLegacySubMethod: (sub) => {
      set({ legacySubMethod: sub });
      get().persistState();
    },

    resetTariffOverrides: () => {
      set({
        tariffOverrides: null,
        tariffMethodOverride: null,
        tripDays: 1,
        driverBataMode: 'daily',
        manualDriverBataTotal: 0,
        legacySubMethod: null,
      });
      get().persistState();
    },

    loadPreset: (preset) => {
      const freshStops = preset.stops.map((st, idx) => ({
        ...st,
        id: `stop-${Date.now()}-${idx}`,
      }));
      set({
        tripName: preset.tripName,
        stops: freshStops,
        includeReturn: preset.includeReturn ?? true,
        manualOverrides: {},
        manualTotalKmOverride: null,
        autoTotalKm: 0,
        legs: [],
        totalKm: 0,
        totalDurationMin: 0,
        hasRoutingError: false,
        distanceError: null,
      });
      get().persistState();
      get().calculateDistances();
    },

    addStop: (location) => {
      const check = validateStopInput(location);
      if (!check.ok) return check;
      const newStop = {
        id: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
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
      if (get().stops.length >= 2) {
        get().calculateDistances();
      }
      return { ok: true };
    },

    updateStop: (stopId, location) => {
      const check = validateStopInput(location);
      if (!check.ok) return check;
      const existing = get().stops.find((s) => s.id === stopId);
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
      const updatedStops = get().stops.map((s) => (s.id === stopId ? updatedStop : s));
      // Req #4: NEVER silently delete manual distances when an endpoint changes —
      // preserve manual legs touching stopId and mark them as needing recalculation.
      const markedLegs = changed
        ? markLegsNeedingRecalcForStop(get().legs, stopId, updatedStop, get().manualOverrides)
        : get().legs;
      const summary = recomputeLegSummary(markedLegs);
      set({
        stops: updatedStops,
        legs: summary.legs,
        autoTotalKm: summary.autoTotalKm,
        totalKm: summary.totalKm,
        totalDurationMin: summary.totalDurationMin,
        routeSource: summary.routeSource,
        hasRoutingError: summary.hasRoutingError,
        distanceError:
          summary.needsRecalcCount > 0
            ? `${summary.needsRecalcCount} leg(s) changed endpoint and kept their manual distance — click Recalc on the leg or edit its KM.`
            : null,
      });
      get().persistState();
      if (changed && updatedStops.length >= 2) {
        get().calculateDistances();
      }
      return { ok: true };
    },

    resetRoute: () => {
      oneDayRequestToken += 1;
      inFlightOneDaySignature = '';
      set({
        stops: [],
        manualOverrides: {},
        manualTotalKmOverride: null,
        localSightseeingKm: 0,
        autoTotalKm: 0,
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

    applyOptimizedStops: (orderedStops) => {
      if (!Array.isArray(orderedStops) || orderedStops.length < 2) return;
      set({ stops: orderedStops });
      get().persistState();
      get().calculateDistances();
    },

    removeStop: (stopId) => {
      const filtered = get().stops.filter((s) => s.id !== stopId);
      const nextOverrides = pruneOverridesForStop(get().manualOverrides, stopId);
      set({ stops: filtered, manualOverrides: nextOverrides, distanceError: null });
      get().persistState();
      if (filtered.length >= 2) {
        get().calculateDistances();
      } else {
        oneDayRequestToken += 1;
        set({
          legs: [],
          autoTotalKm: 0,
          totalKm: 0,
          totalDurationMin: 0,
          hasRoutingError: false,
          routeSource: '',
          isCalculatingDistance: false,
        });
        get().persistState();
      }
    },

    reorderStops: (fromIndex, toIndex) => {
      const list = reorderArray(get().stops, fromIndex, toIndex);
      set({ stops: list });
      get().persistState();
      get().calculateDistances();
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
      const dur = Math.round(km * 1.5 * 10) / 10;
      next[legKey] = km;
      const nowIso = new Date().toISOString();
      const updatedLegs = get().legs.map((leg) =>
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
      const summary = recomputeLegSummary(updatedLegs);
      set({
        manualOverrides: next,
        legs: summary.legs,
        autoTotalKm: summary.autoTotalKm,
        totalKm: summary.totalKm,
        totalDurationMin: summary.totalDurationMin,
        routeSource: summary.routeSource,
        hasRoutingError: summary.hasRoutingError,
        distanceError: null,
      });
      get().persistState();
      return { ok: true };
    },

    recalculateLeg: async (legKey) => {
      const { stops, legs, manualOverrides } = get();
      const [fromId, toId] = String(legKey || '').split('::');
      const fromStop = stops.find((s) => (s.id || s.name) === fromId);
      const toStop = stops.find((s) => (s.id || s.name) === toId);
      const targetLeg = legs.find((l) => l.leg_key === legKey);
      if (!fromStop || !toStop) {
        get().calculateDistances();
        return;
      }
      if (fromStop.lat == null || fromStop.lng == null || toStop.lat == null || toStop.lng == null) {
        set({
          distanceError: `Cannot auto-calculate "${fromStop.name} → ${toStop.name}" — coordinates missing. Pick a mapped location or enter manual KM.`,
        });
        return;
      }

      set({ recalculatingLegKey: legKey, distanceError: null });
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
          distanceError: targetLeg?.source === 'MANUAL'
            ? `Could not recalculate "${fromStop.name} → ${toStop.name}" from OSRM — kept your manual distance (${targetLeg.distance_km} km).`
            : `Could not calculate "${fromStop.name} → ${toStop.name}" from OSRM. Enter manual KM below.`,
        });
        return;
      }

      const nextOverrides = { ...manualOverrides };
      delete nextOverrides[legKey];
      const nowIso = new Date().toISOString();
      const updatedLegs = get().legs.map((leg) =>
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
      const summary = recomputeLegSummary(updatedLegs);
      set({
        manualOverrides: nextOverrides,
        legs: summary.legs,
        autoTotalKm: summary.autoTotalKm,
        totalKm: summary.totalKm,
        totalDurationMin: summary.totalDurationMin,
        routeSource: summary.routeSource,
        hasRoutingError: summary.hasRoutingError,
        recalculatingLegKey: null,
        distanceError: null,
      });
      get().persistState();
    },

    clearSession: () => {
      safeRemoveItem('session', SESSION_KEY);
      set({
        tripName: MADURAI_RAMESWARAM_PRESET.tripName,
        stops: MADURAI_RAMESWARAM_PRESET.stops,
        includeReturn: true,
        manualOverrides: {},
        manualTotalKmOverride: null,
        localSightseeingKm: 0,
        autoTotalKm: 0,
        legs: [],
        totalKm: 0,
        totalDurationMin: 0,
        routeSource: '',
        hasRoutingError: false,
        distanceError: null,
        tariffOverrides: null,
        tariffMethodOverride: null,
        tripDays: 1,
        driverBataMode: 'daily',
        manualDriverBataTotal: 0,
        legacySubMethod: null,
        additionalCharges: EMPTY_CHARGES,
        nightCharge: 0,
        discount: 0,
        customer: EMPTY_CUSTOMER,
      });
    },

    loadFromHistory: (snapshot) => {
      set({
        tripName: snapshot.title || 'Loaded Trip',
        stops: snapshot.stops || [],
        includeReturn: snapshot.includeReturn ?? true,
        manualOverrides: snapshot.manualOverrides || {},
        manualTotalKmOverride: snapshot.manualTotalKmOverride ?? null,
        localSightseeingKm: Number(snapshot.localSightseeingKm) || 0,
        autoTotalKm: snapshot.autoTotalKm || 0,
        legs: snapshot.legs || [],
        totalKm: snapshot.totalKm || 0,
        totalDurationMin: snapshot.totalDurationMin || 0,
        routeSource: snapshot.routeSource || '',
        hasRoutingError: Boolean(snapshot.hasRoutingError),
        tariffOverrides: snapshot.tariffOverrides || null,
        tariffMethodOverride: snapshot.tariffMethodOverride || null,
        tripDays: Math.max(1, parseInt(snapshot.tripDays, 10) || 1),
        driverBataMode: snapshot.driverBataMode === 'total' ? 'total' : 'daily',
        manualDriverBataTotal: Number(snapshot.manualDriverBataTotal) || 0,
        legacySubMethod: snapshot.legacySubMethod ?? null,
        additionalCharges: { ...EMPTY_CHARGES, ...(snapshot.additionalCharges || {}) },
        nightCharge: snapshot.nightCharge ?? 0,
        discount: snapshot.discount ?? 0,
        customer: snapshot.customer || EMPTY_CUSTOMER,
      });
      get().persistState();
    },

    calculateDistances: async () => {
      const { stops, includeReturn, manualOverrides } = get();
      if (stops.length < 2) {
        set({
          legs: [],
          totalKm: 0,
          totalDurationMin: 0,
          hasRoutingError: false,
          distanceError: 'Please add at least a starting location and one destination.',
          isCalculatingDistance: false,
        });
        return;
      }

      const signature = buildRouteSignature(stops, includeReturn, manualOverrides);
      if (get().isCalculatingDistance && inFlightOneDaySignature === signature) {
        return;
      }
      inFlightOneDaySignature = signature;
      const token = ++oneDayRequestToken;
      const prevLegs = get().legs;
      set({ isCalculatingDistance: true, distanceError: null });

      const buildErrorMsg = (failedCount, preservedCount, needsRecalcCount) => {
        if (needsRecalcCount > 0 && failedCount === 0 && preservedCount === 0) {
          return `${needsRecalcCount} leg(s) kept their manual distance after an endpoint change — click Recalc on the leg or edit its KM.`;
        }
        if (failedCount > 0 && preservedCount > 0) {
          return `${failedCount} route leg(s) could not be calculated via OSRM and ${preservedCount} leg(s) kept their previous valid distance. Enter manual leg KM or override Total Journey Distance below.`;
        }
        if (preservedCount > 0) {
          return `Refresh failed for ${preservedCount} route leg(s) — preserved previous valid distance. Retry or edit manually.`;
        }
        if (failedCount > 0) {
          return `${failedCount} route leg(s) failed to calculate from OSRM. Road distance is NOT estimated with straight-line math — enter manual leg distance or override Total Journey Distance below.`;
        }
        return null;
      };

      // 1. Try FastAPI backend multi-route endpoint (capped at 30 stops; >30 falls through to direct OSRM)
      if (stops.length <= 30) {
        try {
          const resp = await apiClient.post('/routing/multi', {
            stops,
            include_return: includeReturn,
            manual_overrides: manualOverrides,
          });
          if (token !== oneDayRequestToken) return;
          if (resp.data && Array.isArray(resp.data.legs)) {
            const merged = mergeLegsPreservingValid(prevLegs, resp.data.legs, manualOverrides);
            inFlightOneDaySignature = '';
            set({
              legs: merged.legs,
              autoTotalKm: merged.autoTotalKm,
              totalKm: merged.totalKm,
              totalDurationMin: merged.totalDurationMin,
              routeSource: merged.routeSource,
              hasRoutingError: merged.hasRoutingError,
              distanceError: buildErrorMsg(merged.failedCount, merged.preservedCount, merged.needsRecalcCount),
              isCalculatingDistance: false,
            });
            get().persistState();
            return;
          }
        } catch {
          // Backend asleep or unreachable -> fall through to direct throttled OSRM fallback
        }
      }

      // 2. Direct client-side OSRM fallback (strictly road distance — never straight-line!)
      const pairs = buildRoutePairs(stops, includeReturn);
      const calculatedLegs = [];
      const nowIso = new Date().toISOString();

      for (const pair of pairs) {
        if (token !== oneDayRequestToken) return;
        const legKey = makeLegKey(pair.from, pair.to);

        if (Object.prototype.hasOwnProperty.call(manualOverrides, legKey)) {
          const km = Number(manualOverrides[legKey]);
          const dur = Math.round(km * 1.5 * 10) / 10;
          calculatedLegs.push({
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
          calculatedLegs.push({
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
            error: 'Missing coordinates. Enter manual road distance.',
          });
          continue;
        }

        const res = await directOsrmRoadDistance(pair.from.lat, pair.from.lng, pair.to.lat, pair.to.lng);
        if (token !== oneDayRequestToken) return;
        if (res && res.success) {
          calculatedLegs.push({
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
          calculatedLegs.push({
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
            error: 'Routing API unavailable. Please retry or enter manual road distance.',
          });
        }
      }

      if (token !== oneDayRequestToken) return;
      inFlightOneDaySignature = '';
      const merged = mergeLegsPreservingValid(prevLegs, calculatedLegs, manualOverrides);
      set({
        legs: merged.legs,
        autoTotalKm: merged.autoTotalKm,
        totalKm: merged.totalKm,
        totalDurationMin: merged.totalDurationMin,
        routeSource: merged.routeSource,
        hasRoutingError: merged.hasRoutingError,
        distanceError: buildErrorMsg(merged.failedCount, merged.preservedCount, merged.needsRecalcCount),
        isCalculatingDistance: false,
      });
      get().persistState();
    },

    getDistanceSummary: () => {
      const { autoTotalKm, manualOverrides, totalKm, localSightseeingKm, manualTotalKmOverride, legs } = get();
      const hasTotalOverride =
        manualTotalKmOverride !== null && manualTotalKmOverride !== undefined && manualTotalKmOverride !== '';
      const routeKm = Number(totalKm) || 0;
      const sightseeingKm = Math.max(0, Number(localSightseeingKm) || 0);
      const combinedKm = Math.round((routeKm + sightseeingKm) * 100) / 100;
      const finalTariffKm = hasTotalOverride ? Number(manualTotalKmOverride) : combinedKm;
      return {
        autoTotalKm: Number(autoTotalKm) || 0,
        manualLegCount: Object.keys(manualOverrides || {}).length,
        calculatedTotalKm: routeKm,
        localSightseeingKm: sightseeingKm,
        combinedCoverageKm: combinedKm,
        manualTotalKmOverride: hasTotalOverride ? Number(manualTotalKmOverride) : null,
        finalTariffKm,
        distanceMode: resolveDistanceMode({ legs, manualOverrides, manualTotalKmOverride }),
      };
    },

    getCalculation: (vehicleTariff, vehicleName = '') => {
      const {
        totalKm,
        localSightseeingKm,
        manualTotalKmOverride,
        includeReturn,
        tariffOverrides,
        tariffMethodOverride,
        tripDays,
        driverBataMode,
        manualDriverBataTotal,
        legacySubMethod,
        additionalCharges,
        nightCharge,
        discount,
      } = get();
      const hasTotalOverride =
        manualTotalKmOverride !== null && manualTotalKmOverride !== undefined && manualTotalKmOverride !== '';
      const sightseeingKm = hasTotalOverride ? 0 : Math.max(0, Number(localSightseeingKm) || 0);
      const routeKm = hasTotalOverride ? Number(manualTotalKmOverride) : Number(totalKm) || 0;
      const finalKm = Math.round((routeKm + sightseeingKm) * 100) / 100;
      const base = vehicleTariff || {};
      const resolvedMethod = normalizeToTwoMethods(
        tariffMethodOverride || tariffOverrides?.tariff_method || base.one_day_tariff_method || 'day_rent_fuel'
      );
      const merged = {
        tariff_method: resolvedMethod,
        trip_type: includeReturn ? 'round_trip' : 'one_way',
        trip_days: Math.max(1, parseInt(tripDays, 10) || 1),
        day_rent: tariffOverrides?.day_rent ?? base.day_rent ?? 0,
        included_km: tariffOverrides?.included_km ?? base.included_km ?? 250,
        extra_km_rate: tariffOverrides?.extra_km_rate ?? base.extra_km_rate ?? base.km_rate ?? 0,
        km_rate: tariffOverrides?.km_rate ?? base.km_rate ?? base.extra_km_rate ?? 0,
        one_way_km_rate: tariffOverrides?.one_way_km_rate ?? base.one_way_km_rate ?? null,
        round_trip_km_rate: tariffOverrides?.round_trip_km_rate ?? base.round_trip_km_rate ?? null,
        min_km_per_day: tariffOverrides?.min_km_per_day ?? base.min_km_per_day ?? base.included_km ?? 250,
        fuel_cost_per_km: tariffOverrides?.fuel_cost_per_km ?? base.fuel_cost_per_km ?? 0,
        driver_bata: tariffOverrides?.driver_bata ?? base.driver_bata ?? 0,
        driver_bata_mode: driverBataMode === 'total' ? 'total' : 'daily',
        manual_driver_bata_total: Number(manualDriverBataTotal) || 0,
        night_charge: tariffOverrides?.night_charge ?? nightCharge ?? base.night_charge ?? 0,
        discount: tariffOverrides?.discount ?? discount ?? base.discount ?? 0,
        custom_base_fee: tariffOverrides?.custom_base_fee ?? base.custom_base_fee ?? 0,
        min_billing_days: tariffOverrides?.min_billing_days ?? base.min_billing_days ?? 1,
        legacy_sub_method: legacySubMethod,
      };
      return {
        config: merged,
        finalKm,
        routeKm,
        localSightseeingKm: sightseeingKm,
        isTotalOverridden: hasTotalOverride,
        result: calculateTripTariff({
          actual_km: routeKm,
          local_sightseeing_km: sightseeingKm,
          ...merged,
          additional_charges: { ...EMPTY_CHARGES, ...(additionalCharges || {}) },
          vehicle_name: vehicleName,
        }),
      };
    },
  };
});
