/** Centralized frontend environment & app constants (v3.2 — Vercel + Render).
 * NEVER place private API keys or secrets in VITE_* variables!
 */
import { normalizeApiBaseUrl } from '../utils/apiUrl';

export const APP_CONFIG = {
  appName: 'Rithish Tours & Travels',
  appSubtitle: 'Vehicle Distance & Tour Tariff Calculator',
  version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '3.2.0',
  apiBaseUrl: normalizeApiBaseUrl(import.meta.env?.VITE_API_BASE_URL),
  apiTimeoutMs: 15000, // Accommodates Render Free wake-up latency
  healthTimeoutMs: 7000,
  coldStartRetryDelayMs: 12000,
  coldStartMaxRetries: 2,
  maxImportFileBytes: 1024 * 1024, // 1 MB JSON backup cap
  maxImportedVehicles: 200,
};
