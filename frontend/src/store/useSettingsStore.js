import { create } from 'zustand';
import { safeGetItem, safeSetItem, safeRemoveItem } from '../services/storageService';

const STORAGE_KEY = 'rtt_company_settings_v2';

/**
 * Central automatic charge & tariff rules.
 * `null` explicitly means "NOT CONFIGURED" (surfaces a configuration warning in the UI
 * instead of silently assuming ₹0). Setting `0` explicitly marks it configured as ₹0.
 *
 * NOTE: There is NO live third-party toll/parking API in this project; toll & parking
 * allowances are clearly identified as configurable estimates.
 */
export const DEFAULT_TARIFF_RULES = {
  local: {
    method: 'legacy_fuel',        // Auto: <= threshold -> Day Rent + Fuel + Batta | > threshold -> Per-KM + Batta
    day_rent: 1600,
    included_km: 300,
    extra_km_rate: 11,
    fuel_cost_per_km: 11,
    km_rate: 16,
    driver_bata_per_day: 200,
    toll_mode: 'per_trip',        // 'per_trip' | 'per_day' | 'per_km'
    toll_value: 0,
    parking_mode: 'per_trip',     // 'per_trip' | 'per_day' | 'per_stop'
    parking_value: 0,
    extra_charge_label: 'Other Expenses',
    extra_charge_value: null,
  },
  one_day: {
    method: 'legacy_fuel',
    day_rent: 1600,
    included_km: 300,
    extra_km_rate: 11,
    fuel_cost_per_km: 11,
    km_rate: 16,
    driver_bata_per_day: 200,
    toll_mode: 'per_trip',
    toll_value: 0,
    parking_mode: 'per_trip',
    parking_value: 0,
    extra_charge_label: 'Other Expenses',
    extra_charge_value: null,
  },
  multi_day: {
    method: 'legacy_fuel',
    day_rent: 1600,
    included_km: 300,
    extra_km_rate: 11,
    fuel_cost_per_km: 11,
    km_rate: 16,
    driver_bata_per_day: 200,
    toll_mode: 'per_day',
    toll_value: 0,
    parking_mode: 'per_day',
    parking_value: 0,
    extra_charge_label: 'Other Expenses',
    extra_charge_value: null,
  },
};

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
  tariffRules: DEFAULT_TARIFF_RULES,
};

function mergeRules(saved) {
  const out = {};
  for (const mode of ['local', 'one_day', 'multi_day']) {
    out[mode] = {
      ...DEFAULT_TARIFF_RULES[mode],
      ...(saved?.[mode] || {}),
    };
  }
  return out;
}

function loadSettings() {
  try {
    const raw = safeGetItem('local', STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        company: { ...DEFAULT_COMPANY_SETTINGS.company, ...(parsed.company || {}) },
        defaults: { ...DEFAULT_COMPANY_SETTINGS.defaults, ...(parsed.defaults || {}) },
        tariffRules: mergeRules(parsed.tariffRules),
      };
    }
  } catch {
    // ignore parse errors
  }
  return DEFAULT_COMPANY_SETTINGS;
}

function persist(state) {
  safeSetItem(
    'local',
    STORAGE_KEY,
    JSON.stringify({
      company: state.company,
      defaults: state.defaults,
      tariffRules: state.tariffRules,
    })
  );
}

export const useSettingsStore = create((set, get) => {
  const initial = loadSettings();
  return {
    company: initial.company,
    defaults: initial.defaults,
    tariffRules: initial.tariffRules,

    updateCompany: (updates) => {
      const next = { ...get().company, ...updates };
      const state = { ...get(), company: next };
      set({ company: next });
      persist(state);
    },

    updateDefaults: (updates) => {
      const next = { ...get().defaults, ...updates };
      const state = { ...get(), defaults: next };
      set({ defaults: next });
      persist(state);
    },

    updateTariffRule: (tripMode, updates) => {
      if (!['local', 'one_day', 'multi_day'].includes(tripMode)) return;
      const curr = get().tariffRules;
      const nextRules = {
        ...curr,
        [tripMode]: {
          ...curr[tripMode],
          ...updates,
        },
      };
      const state = { ...get(), tariffRules: nextRules };
      set({ tariffRules: nextRules });
      persist(state);
    },

    replaceSettings: (data) => {
      const nextCompany = { ...DEFAULT_COMPANY_SETTINGS.company, ...(data?.company || {}) };
      const nextDefaults = { ...DEFAULT_COMPANY_SETTINGS.defaults, ...(data?.defaults || {}) };
      const nextRules = mergeRules(data?.tariffRules || get().tariffRules);
      const state = { company: nextCompany, defaults: nextDefaults, tariffRules: nextRules };
      set(state);
      persist(state);
    },

    resetSettings: () => {
      set(DEFAULT_COMPANY_SETTINGS);
      safeRemoveItem('local', STORAGE_KEY);
    },
  };
});
