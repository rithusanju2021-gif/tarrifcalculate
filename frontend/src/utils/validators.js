/** Pure, testable validators & numeric parsers for vehicle CRUD, coordinates & JSON backups (v3.1). */

const VALID_METHODS = new Set([
  'km_wise',
  'day_rent_fuel',
  'day_rent',
  'per_km',
  'per_km_flat',
  'fixed_daily',
  'hybrid',
  'legacy_fuel',
  'custom',
]);
const MAX_BACKUP_VEHICLES = 200;

export function parseNonNeg(raw, fallback = 0) {
  if (raw === '' || raw === null || raw === undefined) return fallback;
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw).replaceAll(',', '').trim());
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** Rejects blank/whitespace strings so "" is NEVER coerced to (0, 0) Null Island (fixes AUD-010). */
export function hasValidCoordinates(stop) {
  if (!stop) return false;
  const rawLat = stop.lat;
  const rawLng = stop.lng;
  if (
    rawLat === null ||
    rawLat === undefined ||
    rawLng === null ||
    rawLng === undefined ||
    String(rawLat).trim() === '' ||
    String(rawLng).trim() === ''
  ) {
    return false;
  }
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

export function validateVehicleForm(form) {
  const errors = [];
  const name = String(form?.name || '').trim();
  if (!name) errors.push('Vehicle name is required.');
  if (name.length > 120) errors.push('Vehicle name must be 120 characters or fewer.');

  if (form?.seating_capacity !== undefined && form?.seating_capacity !== null && form?.seating_capacity !== '') {
    const seats = Number(form.seating_capacity);
    if (!Number.isInteger(seats) || seats < 1 || seats > 80) {
      errors.push('Seating capacity must be a whole number between 1 and 80.');
    }
  }

  const numericChecks = [
    ['day_rent', 'Daily rental'],
    ['included_km', 'Included KM'],
    ['extra_km_rate', 'Extra KM rate'],
    ['km_rate', 'Per-KM rate'],
    ['min_km_per_day', 'Minimum KM / day'],
    ['fuel_cost_per_km', 'Fuel cost / KM'],
    ['driver_bata', 'Driver bata'],
  ];
  for (const [key, label] of numericChecks) {
    if (!(key in (form || {}))) continue;
    const raw = form?.[key];
    if (raw === '' || raw === null || raw === undefined) {
      errors.push(`${label} is required (enter 0 or greater).`);
      continue;
    }
    const val = Number(raw);
    if (!Number.isFinite(val) || val < 0) {
      errors.push(`${label} must be a finite number >= 0.`);
    }
  }

  if (form?.min_billing_days !== undefined && form?.min_billing_days !== null && form?.min_billing_days !== '') {
    const minDays = Number(form.min_billing_days);
    if (!Number.isInteger(minDays) || minDays < 1 || minDays > 365) {
      errors.push('Minimum billing days must be a whole number between 1 and 365.');
    }
  }

  if (form?.one_day_tariff_method !== undefined && !VALID_METHODS.has(form.one_day_tariff_method)) {
    errors.push('Invalid default one-day tariff method.');
  }
  if (form?.multi_day_tariff_method !== undefined && !VALID_METHODS.has(form.multi_day_tariff_method)) {
    errors.push('Invalid default multi-day tariff method.');
  }

  return errors;
}

/** Strict JSON backup validator (fixes AUD-013). */
export function validateConfigBackup(parsed) {
  const errors = [];
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, errors: ['Backup file must be a JSON object.'] };
  }
  const hasVehicles = Array.isArray(parsed.vehicles);
  const hasCompany = parsed.company && typeof parsed.company === 'object' && !Array.isArray(parsed.company);
  if (!hasVehicles && !hasCompany) {
    return { ok: false, errors: ['Backup JSON must contain a "vehicles" array or "company" settings object.'] };
  }

  if (hasVehicles) {
    if (parsed.vehicles.length === 0) {
      errors.push('Vehicles array is empty.');
    } else if (parsed.vehicles.length > MAX_BACKUP_VEHICLES) {
      errors.push(`Vehicles array exceeds maximum allowed count (${MAX_BACKUP_VEHICLES}).`);
    }
    parsed.vehicles.forEach((v, idx) => {
      if (!v || typeof v !== 'object' || Array.isArray(v) || !String(v.name || '').trim()) {
        errors.push(`Vehicle #${idx + 1} is missing a valid name.`);
        return;
      }
      if (String(v.name).trim().length > 120) {
        errors.push(`Vehicle #${idx + 1} name exceeds 120 characters.`);
      }
      if (v.seating_capacity !== undefined && v.seating_capacity !== null) {
        const seats = Number(v.seating_capacity);
        if (!Number.isInteger(seats) || seats < 1 || seats > 80) {
          errors.push(`Vehicle "${v.name}" has invalid seating_capacity.`);
        }
      }
      if (v.is_active !== undefined && typeof v.is_active !== 'boolean') {
        errors.push(`Vehicle "${v.name}" has invalid is_active flag (must be boolean).`);
      }

      const t = v.tariff && typeof v.tariff === 'object' ? v.tariff : v;
      for (const field of [
        'day_rent',
        'included_km',
        'extra_km_rate',
        'km_rate',
        'min_km_per_day',
        'fuel_cost_per_km',
        'driver_bata',
      ]) {
        if (t[field] !== undefined && t[field] !== null) {
          const n = Number(t[field]);
          if (!Number.isFinite(n) || n < 0) {
            errors.push(`Vehicle "${v.name}" has invalid ${field}.`);
          }
        }
      }
      if (t.min_billing_days !== undefined && t.min_billing_days !== null) {
        const md = Number(t.min_billing_days);
        if (!Number.isInteger(md) || md < 1 || md > 365) {
          errors.push(`Vehicle "${v.name}" has invalid min_billing_days.`);
        }
      }
      for (const methodField of ['one_day_tariff_method', 'multi_day_tariff_method']) {
        if (t[methodField] !== undefined && t[methodField] !== null && !VALID_METHODS.has(t[methodField])) {
          errors.push(`Vehicle "${v.name}" has invalid ${methodField}.`);
        }
      }
    });
  }

  if (hasCompany) {
    for (const [k, maxLen] of [
      ['name', 120],
      ['tagline', 160],
      ['phone', 60],
      ['email', 120],
      ['website', 120],
      ['address', 200],
      ['terms', 800],
    ]) {
      if (parsed.company[k] !== undefined && parsed.company[k] !== null) {
        if (typeof parsed.company[k] !== 'string') {
          errors.push(`Company field "${k}" must be a string.`);
        } else if (parsed.company[k].length > maxLen) {
          errors.push(`Company field "${k}" exceeds ${maxLen} characters.`);
        }
      }
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    errors: [],
    summary: {
      vehicleCount: hasVehicles ? parsed.vehicles.length : 0,
      hasCompany: Boolean(hasCompany),
    },
  };
}
