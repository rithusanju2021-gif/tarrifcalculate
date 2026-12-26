import { create } from 'zustand';
import apiClient, { directOsrmRoadDistance } from '../services/apiClient';
import { calculateTripTariff } from './pricingEngine';
import { safeGetItem, safeSetItem, safeRemoveItem } from '../services/storageService';
import { makeLegKey, reorderArray, buildRoutePairs, computeOverallRouteStatus } from '../utils/itinerary';
import { hasValidCoordinates } from '../utils/validators';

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

// Monotonic request token prevents stale async routing responses overwriting newer edits
let oneDayRequestToken = 0;

export const useOneDayStore = create((set, get) => {
  const saved = loadSession();

  return {
    tripName: saved?.tripName || MADURAI_RAMESWARAM_PRESET.tripName,
    stops: saved?.stops || MADURAI_RAMESWARAM_PRESET.stops,
    includeReturn: saved?.includeReturn !== undefined ? saved.includeReturn : true,
    manualOverrides: saved?.manualOverrides || {}, // keyed by "fromId::toId" -> survives reorder accurately!
    legs: saved?.legs || [],
    totalKm: saved?.totalKm || 0,
    totalDurationMin: saved?.totalDurationMin || 0,
    routeSource: saved?.routeSource || '',
    hasRoutingError: saved?.hasRoutingError || false,
    isCalculatingDistance: false,
    distanceError: null,
    tariffOverrides: saved?.tariffOverrides || null,
    tariffMethodOverride: saved?.tariffMethodOverride || null,
    legacySubMethod: saved?.legacySubMethod ?? null,
    additionalCharges: saved?.additionalCharges || EMPTY_CHARGES,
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
          legs: s.legs,
          totalKm: s.totalKm,
          totalDurationMin: s.totalDurationMin,
          routeSource: s.routeSource,
          hasRoutingError: s.hasRoutingError,
          tariffOverrides: s.tariffOverrides,
          tariffMethodOverride: s.tariffMethodOverride,
          legacySubMethod: s.legacySubMethod,
          additionalCharges: s.additionalCharges,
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

    setTariffOverrides: (updates) => {
      set({ tariffOverrides: { ...(get().tariffOverrides || {}), ...updates } });
      get().persistState();
    },

    setTariffMethodOverride: (method) => {
      set({ tariffMethodOverride: method });
      get().persistState();
    },

    setLegacySubMethod: (sub) => {
      set({ legacySubMethod: sub });
      get().persistState();
    },

    resetTariffOverrides: () => {
      set({ tariffOverrides: null, tariffMethodOverride: null, legacySubMethod: null });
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
      const name = String(location?.name || location?.display_name || '').trim();
      if (!name) return { ok: false, error: 'Location name cannot be empty.' };
      const hasRawLat = location?.lat !== null && location?.lat !== undefined && String(location.lat).trim() !== '';
      const hasRawLng = location?.lng !== null && location?.lng !== undefined && String(location.lng).trim() !== '';
      if (hasRawLat !== hasRawLng) {
        return { ok: false, error: 'Both latitude and longitude must be provided together.' };
      }
      let lat = null;
      let lng = null;
      if (hasRawLat && hasRawLng) {
        if (!hasValidCoordinates(location)) {
          return { ok: false, error: 'Selected location has invalid coordinates.' };
        }
        lat = Number(location.lat);
        lng = Number(location.lng);
      }
      const newStop = {
        id: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name,
        district: location?.district || '',
        state: location?.state || '',
        lat,
        lng,
      };
      set({ stops: [...get().stops, newStop], distanceError: null });
      get().persistState();
      get().calculateDistances();
      return { ok: true };
    },

    applyOptimizedStops: (orderedStops) => {
      if (!Array.isArray(orderedStops) || orderedStops.length < 2) return;
      set({ stops: orderedStops });
      get().persistState();
      get().calculateDistances();
    },

    removeStop: (stopId) => {
      const filtered = get().stops.filter((s) => s.id !== stopId);
      set({ stops: filtered });
      get().persistState();
      if (filtered.length >= 2) {
        get().calculateDistances();
      } else {
        set({ legs: [], totalKm: 0, totalDurationMin: 0, hasRoutingError: false, routeSource: '' });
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
      } else {
        const parsed = parseFloat(value);
        if (!Number.isFinite(parsed) || parsed < 0) return;
        next[legKey] = Math.round(parsed * 100) / 100;
      }
      set({ manualOverrides: next });
      get().persistState();
      get().calculateDistances();
    },

    clearSession: () => {
      safeRemoveItem('session', SESSION_KEY);
      set({
        tripName: MADURAI_RAMESWARAM_PRESET.tripName,
        stops: MADURAI_RAMESWARAM_PRESET.stops,
        includeReturn: true,
        manualOverrides: {},
        legs: [],
        totalKm: 0,
        totalDurationMin: 0,
        routeSource: '',
        hasRoutingError: false,
        distanceError: null,
        tariffOverrides: null,
        tariffMethodOverride: null,
        legacySubMethod: null,
        additionalCharges: EMPTY_CHARGES,
        customer: EMPTY_CUSTOMER,
      });
    },

    loadFromHistory: (snapshot) => {
      set({
        tripName: snapshot.title || 'Loaded Trip',
        stops: snapshot.stops || [],
        includeReturn: snapshot.includeReturn ?? true,
        manualOverrides: snapshot.manualOverrides || {},
        legs: snapshot.legs || [],
        totalKm: snapshot.totalKm || 0,
        totalDurationMin: snapshot.totalDurationMin || 0,
        routeSource: snapshot.routeSource || '',
        hasRoutingError: Boolean(snapshot.hasRoutingError),
        tariffOverrides: snapshot.tariffOverrides || null,
        tariffMethodOverride: snapshot.tariffMethodOverride || null,
        legacySubMethod: snapshot.legacySubMethod ?? null,
        additionalCharges: snapshot.additionalCharges || EMPTY_CHARGES,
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

      const token = ++oneDayRequestToken;
      set({ isCalculatingDistance: true, distanceError: null });

      // 1. Try FastAPI backend multi-route endpoint
      try {
        const resp = await apiClient.post('/routing/multi', {
          stops,
          include_return: includeReturn,
          manual_overrides: manualOverrides,
        });
        if (token !== oneDayRequestToken) return;
        if (resp.data && Array.isArray(resp.data.legs)) {
          set({
            legs: resp.data.legs,
            totalKm: resp.data.total_km,
            totalDurationMin: resp.data.total_duration_min,
            routeSource: resp.data.source,
            hasRoutingError: Boolean(resp.data.has_error),
            distanceError: resp.data.has_error
              ? `${resp.data.failed_legs_count} route leg(s) could not be calculated via OSRM. Enter manual road distance or retry.`
              : null,
            isCalculatingDistance: false,
          });
          get().persistState();
          return;
        }
      } catch {
        // Backend asleep or unreachable -> fall through to direct throttled OSRM fallback
      }

      // 2. Direct client-side OSRM fallback (strictly road distance — never straight-line!)
      const pairs = buildRoutePairs(stops, includeReturn);
      const calculatedLegs = [];
      let totalKm = 0;
      let totalDurationMin = 0;
      let failed = 0;

      for (const pair of pairs) {
        if (token !== oneDayRequestToken) return;
        const legKey = makeLegKey(pair.from, pair.to);

        if (Object.prototype.hasOwnProperty.call(manualOverrides, legKey)) {
          const km = Number(manualOverrides[legKey]);
          const dur = Math.round(km * 1.5 * 10) / 10;
          calculatedLegs.push({
            from: pair.from.name,
            to: pair.to.name,
            leg_key: legKey,
            leg_index: pair.legIndex,
            distance_km: km,
            duration_min: dur,
            source: 'MANUAL',
            success: true,
            error: '',
          });
          totalKm += km;
          totalDurationMin += dur;
          continue;
        }

        if (pair.from.lat == null || pair.from.lng == null || pair.to.lat == null || pair.to.lng == null) {
          calculatedLegs.push({
            from: pair.from.name,
            to: pair.to.name,
            leg_key: legKey,
            leg_index: pair.legIndex,
            distance_km: 0,
            duration_min: 0,
            source: 'UNAVAILABLE',
            success: false,
            error: 'Missing coordinates. Enter manual road distance.',
          });
          failed += 1;
          continue;
        }

        const res = await directOsrmRoadDistance(pair.from.lat, pair.from.lng, pair.to.lat, pair.to.lng);
        if (token !== oneDayRequestToken) return;
        if (res && res.success) {
          calculatedLegs.push({
            from: pair.from.name,
            to: pair.to.name,
            leg_key: legKey,
            leg_index: pair.legIndex,
            distance_km: res.distance_km,
            duration_min: res.duration_min,
            source: res.source || 'LIVE',
            success: true,
            error: '',
          });
          totalKm += res.distance_km;
          totalDurationMin += res.duration_min;
        } else {
          calculatedLegs.push({
            from: pair.from.name,
            to: pair.to.name,
            leg_key: legKey,
            leg_index: pair.legIndex,
            distance_km: 0,
            duration_min: 0,
            source: 'UNAVAILABLE',
            success: false,
            error: 'Routing API unavailable. Please retry or enter manual road distance.',
          });
          failed += 1;
        }
      }

      if (token !== oneDayRequestToken) return;
      const overallSource = computeOverallRouteStatus(calculatedLegs);

      set({
        legs: calculatedLegs,
        totalKm: Math.round(totalKm * 100) / 100,
        totalDurationMin: Math.round(totalDurationMin * 10) / 10,
        routeSource: overallSource,
        hasRoutingError: failed > 0,
        distanceError:
          failed > 0
            ? `${failed} route leg(s) failed to calculate from OSRM. Road distance is NOT estimated with straight-line math — please retry or enter manual road distance.`
            : null,
        isCalculatingDistance: false,
      });
      get().persistState();
    },

    getCalculation: (vehicleTariff, vehicleName = '') => {
      const { totalKm, tariffOverrides, tariffMethodOverride, legacySubMethod, additionalCharges } = get();
      const base = vehicleTariff || {};
      const merged = {
        tariff_method: tariffMethodOverride || tariffOverrides?.tariff_method || base.one_day_tariff_method || 'day_rent',
        day_rent: tariffOverrides?.day_rent ?? base.day_rent ?? 0,
        included_km: tariffOverrides?.included_km ?? base.included_km ?? 250,
        extra_km_rate: tariffOverrides?.extra_km_rate ?? base.extra_km_rate ?? base.km_rate ?? 0,
        km_rate: tariffOverrides?.km_rate ?? base.km_rate ?? base.extra_km_rate ?? 0,
        min_km_per_day: tariffOverrides?.min_km_per_day ?? base.min_km_per_day ?? base.included_km ?? 250,
        fuel_cost_per_km: tariffOverrides?.fuel_cost_per_km ?? base.fuel_cost_per_km ?? 0,
        driver_bata: tariffOverrides?.driver_bata ?? base.driver_bata ?? 0,
        min_billing_days: tariffOverrides?.min_billing_days ?? base.min_billing_days ?? 1,
        legacy_sub_method: legacySubMethod,
      };
      return {
        config: merged,
        result: calculateTripTariff({
          actual_km: totalKm,
          trip_days: 1,
          ...merged,
          additional_charges: additionalCharges,
          vehicle_name: vehicleName,
        }),
      };
    },
  };
});
