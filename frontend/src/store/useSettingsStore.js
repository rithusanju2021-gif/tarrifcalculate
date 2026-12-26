import { create } from 'zustand';
import { safeGetItem, safeSetItem, safeRemoveItem } from '../services/storageService';

const STORAGE_KEY = 'rtt_company_settings_v2';

export const DEFAULT_COMPANY_SETTINGS = {
  company: {
    name: 'Rithish Tours & Travels',
    tagline: 'South India Tour Packages & Tourist Vehicle Rentals',
    phone: '',
    email: '',
    website: 'rithishtoursandtravels.in',
    address: 'Tamil Nadu, India',
    terms:
      'Toll charges, parking fees, inter-state permit taxes, hill-station entry fees, and GST (if applicable) are extra at actuals unless explicitly included above. Night driving allowance may apply between 10:00 PM and 5:00 AM. Quotation is valid for 7 days.',
  },
  defaults: {
    one_day_tariff_method: 'day_rent',
    multi_day_tariff_method: 'per_km',
    default_included_km: 250,
    default_min_km_per_day: 250,
    default_min_billing_days: 1,
  },
};

function loadSettings() {
  try {
    const raw = safeGetItem('local', STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        company: { ...DEFAULT_COMPANY_SETTINGS.company, ...(parsed.company || {}) },
        defaults: { ...DEFAULT_COMPANY_SETTINGS.defaults, ...(parsed.defaults || {}) },
      };
    }
  } catch {
    // ignore parse errors
  }
  return DEFAULT_COMPANY_SETTINGS;
}

export const useSettingsStore = create((set, get) => {
  const initial = loadSettings();
  return {
    company: initial.company,
    defaults: initial.defaults,

    updateCompany: (updates) => {
      const next = { ...get().company, ...updates };
      set({ company: next });
      safeSetItem('local', STORAGE_KEY, JSON.stringify({ company: next, defaults: get().defaults }));
    },

    updateDefaults: (updates) => {
      const next = { ...get().defaults, ...updates };
      set({ defaults: next });
      safeSetItem('local', STORAGE_KEY, JSON.stringify({ company: get().company, defaults: next }));
    },

    replaceSettings: (data) => {
      const nextCompany = { ...DEFAULT_COMPANY_SETTINGS.company, ...(data?.company || {}) };
      const nextDefaults = { ...DEFAULT_COMPANY_SETTINGS.defaults, ...(data?.defaults || {}) };
      set({ company: nextCompany, defaults: nextDefaults });
      safeSetItem('local', STORAGE_KEY, JSON.stringify({ company: nextCompany, defaults: nextDefaults }));
    },

    resetSettings: () => {
      set(DEFAULT_COMPANY_SETTINGS);
      safeRemoveItem('local', STORAGE_KEY);
    },
  };
});
