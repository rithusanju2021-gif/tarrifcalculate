import axios from 'axios';
import { APP_CONFIG } from '../config/env';

// Centralized environment-configurable API client (never put private keys in frontend!)
export const API_BASE_URL = APP_CONFIG.apiBaseUrl;

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: APP_CONFIG.apiTimeoutMs,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// Bounded client-side fallback route cache (TTL 1 hour, max 300 entries)
const CLIENT_CACHE_TTL = 60 * 60 * 1000;
const CLIENT_CACHE_MAX = 300;
const clientRouteCache = new Map();
const inflightDirectRequests = new Map();

function roundCoord(v) {
  return Number(v).toFixed(4);
}

export async function checkBackendHealth() {
  const start = performance.now();
  try {
    const res = await apiClient.get('/health', { timeout: APP_CONFIG.healthTimeoutMs });
    const latencyMs = Math.round(performance.now() - start);
    return {
      status: res.data?.status === 'online' ? 'online' : 'degraded',
      latencyMs,
      version: res.data?.version || null,
      routingProvider: res.data?.routing_provider || 'osrm',
      routingStatus: res.data?.routing_status || 'configured',
      geocodingProvider: res.data?.geocoding_provider || 'nominatim',
      serverPdfAvailable: Boolean(res.data?.server_pdf_available),
      cache: res.data?.cache || null,
    };
  } catch (err) {
    const isTimeout = err.code === 'ECONNABORTED';
    return {
      status: isTimeout ? 'sleeping' : 'offline',
      latencyMs: null,
      version: null,
      routingProvider: 'osrm (direct fallback)',
      routingStatus: 'fallback',
      serverPdfAvailable: false,
      error: isTimeout
        ? 'Backend timed out (free tier may be waking up, ~30–60s).'
        : 'Backend API unreachable. Local tariff calculations and fallback routing remain active.',
    };
  }
}

export async function suggestOptimizedOrder(stops, includeReturn = true) {
  const res = await apiClient.post(
    '/routing/optimize',
    { stops, include_return: includeReturn },
    { timeout: APP_CONFIG.apiTimeoutMs }
  );
  return res.data;
}

/**
 * Direct OSRM driving fallback (used only when backend is asleep/offline).
 * Uses bounded TTL cache + in-flight deduplication + >= 1.05s throttling.
 * Never returns straight-line distance — returns null on failure.
 */
let lastDirectOsrmCall = 0;

export async function directOsrmRoadDistance(lat1, lng1, lat2, lng2) {
  const aLat = Number(lat1);
  const aLng = Number(lng1);
  const bLat = Number(lat2);
  const bLng = Number(lng2);
  if (
    !Number.isFinite(aLat) || !Number.isFinite(aLng) || !Number.isFinite(bLat) || !Number.isFinite(bLng) ||
    Math.abs(aLat) > 90 || Math.abs(bLat) > 90 || Math.abs(aLng) > 180 || Math.abs(bLng) > 180
  ) {
    return null;
  }
  if (Math.abs(aLat - bLat) < 0.0001 && Math.abs(aLng - bLng) < 0.0001) {
    return { distance_km: 0, duration_min: 0, source: 'LIVE', success: true };
  }

  const key = `${roundCoord(aLat)},${roundCoord(aLng)}->${roundCoord(bLat)},${roundCoord(bLng)}`;
  const cached = clientRouteCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return { ...cached.value, source: 'CACHED' };
  }

  if (inflightDirectRequests.has(key)) {
    return inflightDirectRequests.get(key);
  }

  const promise = (async () => {
    const now = Date.now();
    const waitMs = Math.max(0, 1050 - (now - lastDirectOsrmCall));
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    lastDirectOsrmCall = Date.now();

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${lng1},${lat1};${lng2},${lat2}?overview=false&alternatives=false`;
        const resp = await axios.get(url, { timeout: 8000 });
        if (resp.data?.code === 'Ok' && resp.data?.routes?.length > 0) {
          const route = resp.data.routes[0];
          const val = {
            distance_km: Math.round((route.distance / 1000) * 100) / 100,
            duration_min: Math.round((route.duration / 60) * 10) / 10,
            source: 'LIVE',
            success: true,
          };
          clientRouteCache.set(key, { value: val, expiresAt: Date.now() + CLIENT_CACHE_TTL });
          if (clientRouteCache.size > CLIENT_CACHE_MAX) {
            const oldestKey = clientRouteCache.keys().next().value;
            clientRouteCache.delete(oldestKey);
          }
          return val;
        }
        return null;
      } catch (err) {
        const status = err?.response?.status;
        const isTransient =
          status === 502 || status === 503 || status === 504 || err?.code === 'ECONNABORTED';
        if (isTransient && attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          continue;
        }
        console.warn('Direct OSRM fallback failed:', err.message);
        return null;
      }
    }
    return null;
  })();

  inflightDirectRequests.set(key, promise);
  try {
    return await promise;
  } finally {
    inflightDirectRequests.delete(key);
  }
}

export default apiClient;
