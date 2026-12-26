/**
 * Centralized Tariff Calculation Engine (v3.0) for Rithish Tours & Travels.
 *
 * Uses EXACT BigInt integer-paise arithmetic with ROUND_HALF_UP so every calculation
 * matches Python's backend Decimal engine bit-for-bit (zero IEEE 754 float drift).
 *
 * Supports:
 *   A. day_rent    — Base Day Rent + Extra KM (strictly beyond included KM; zero double-charge) + Driver Bata + Additional Charges
 *   B. per_km      — max(Actual KM, Min Billable KM) * Per-KM Rate + Driver Bata + Additional Charges
 *   C. legacy_fuel — Preserved existing RTT rule (Method 1: Rent + Fuel/KM; Method 2: Entire KM * Rate)
 */

const DECIMAL_RE = /^-?\d+(?:\.\d+)?$/;

/**
 * Parse a decimal string/number strictly into scaled BigInt (default scale = 10^2 = paise).
 * Uses ROUND_HALF_UP on extra fractional digits and clamps negatives to 0n.
 */
function parseToScaledBigInt(val, fallbackStr = '0', scaleDigits = 2) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    val = fallbackStr;
  }
  let s = typeof val === 'number' ? (Number.isFinite(val) ? String(val) : fallbackStr) : String(val).replaceAll(',', '').trim();
  if (!s) s = fallbackStr;

  // Expand scientific notation cleanly (including very large/small exponents)
  if (/e/i.test(s)) {
    const n = Number(s);
    if (!Number.isFinite(n)) return parseToScaledBigInt(fallbackStr, '0', scaleDigits);
    if (n < 0) return 0n;
    const match = s.match(/^([0-9]+)(?:\.([0-9]+))?[eE]([+-]?[0-9]+)$/);
    if (match) {
      const intPart = match[1];
      const fracPart = match[2] || '';
      const exp = parseInt(match[3], 10);
      if (Math.abs(exp) <= 30) {
        const digits = intPart + fracPart;
        const pointPos = intPart.length + exp;
        if (pointPos <= 0) {
          s = `0.${'0'.repeat(-pointPos)}${digits}`;
        } else if (pointPos >= digits.length) {
          s = `${digits}${'0'.repeat(pointPos - digits.length)}`;
        } else {
          s = `${digits.slice(0, pointPos)}.${digits.slice(pointPos)}`;
        }
      } else {
        s = n.toFixed(scaleDigits + 6);
      }
    } else {
      s = n.toFixed(scaleDigits + 6);
    }
  }

  if (!DECIMAL_RE.test(s)) {
    return parseToScaledBigInt(fallbackStr, '0', scaleDigits);
  }
  if (s.startsWith('-')) return 0n;

  const [intStr, fracRaw = ''] = s.split('.');
  const padded = fracRaw.padEnd(scaleDigits + 1, '0');
  const keepFrac = padded.slice(0, scaleDigits);
  const nextDigit = Number(padded[scaleDigits] || '0');
  let scaled = BigInt(intStr || '0') * 10n ** BigInt(scaleDigits) + BigInt(keepFrac || '0');
  if (nextDigit >= 5) {
    scaled += 1n;
  }
  return scaled;
}

/**
 * Multiply two paise-scaled BigInts (each 10^2) and return paise-scaled BigInt (10^2),
 * rounded strictly with ROUND_HALF_UP: (a * b + 50) / 100.
 */
function mulPaise(aPaise, bPaise) {
  const prod = aPaise * bPaise;
  return (prod + 50n) / 100n;
}

function paiseToNumber(p) {
  return Number(p) / 100;
}

function formatPaiseRaw(p) {
  const abs = p < 0n ? -p : p;
  const intPart = abs / 100n;
  const fracPart = String(abs % 100n).padStart(2, '0');
  return `${p < 0n ? '-' : ''}${intPart}.${fracPart}`;
}

export function formatIndianCurrency(val, prefix = '₹') {
  const p = typeof val === 'bigint' ? val : parseToScaledBigInt(val, '0', 2);
  const raw = formatPaiseRaw(p);
  const neg = raw.startsWith('-');
  const clean = neg ? raw.slice(1) : raw;
  const [intPart, fracPart] = clean.split('.');
  let grouped = intPart;
  if (intPart.length > 3) {
    const last3 = intPart.slice(-3);
    let rest = intPart.slice(0, -3);
    const groups = [];
    while (rest.length > 2) {
      groups.unshift(rest.slice(-2));
      rest = rest.slice(0, -2);
    }
    if (rest) groups.unshift(rest);
    grouped = `${groups.join(',')},${last3}`;
  }
  return `${neg ? '-' : ''}${prefix}${grouped}.${fracPart}`;
}

function formatKmPaise(p) {
  const raw = formatPaiseRaw(p);
  return raw.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

export function validateTariffInputs(data = {}) {
  const errors = [];
  const checks = [
    ['actual_km', 'Total KM'],
    ['day_rent', 'Daily Rental'],
    ['included_km', 'Included KM'],
    ['extra_km_rate', 'Extra KM Rate'],
    ['km_rate', 'Per-KM Rate'],
    ['min_km_per_day', 'Minimum KM / Day'],
    ['fuel_cost_per_km', 'Fuel Cost / KM'],
    ['driver_bata', 'Driver Bata'],
  ];

  for (const [key, label] of checks) {
    if (data[key] === undefined || data[key] === null || data[key] === '') continue;
    if (typeof data[key] === 'boolean') {
      errors.push(`${label} must be a valid number.`);
      continue;
    }
    const n = Number(data[key]);
    if (!Number.isFinite(n)) {
      errors.push(`${label} must be a finite number.`);
    } else if (n < 0) {
      errors.push(`${label} cannot be negative.`);
    }
  }

  for (const [key, label] of [
    ['trip_days', 'Trip Days'],
    ['min_billing_days', 'Minimum Billing Days'],
  ]) {
    if (data[key] === undefined || data[key] === null || data[key] === '') continue;
    const n = Number(data[key]);
    if (!Number.isInteger(n) || n < 1) {
      errors.push(`${label} must be a whole number >= 1.`);
    }
  }

  if (data.vehicle_name !== undefined && !String(data.vehicle_name || '').trim()) {
    errors.push('Vehicle name is required.');
  }

  return errors;
}

export function normalizeAdditionalCharges(raw = {}) {
  const tollP = parseToScaledBigInt(raw?.toll, '0', 2);
  const parkingP = parseToScaledBigInt(raw?.parking, '0', 2);
  const permitP = parseToScaledBigInt(raw?.permit, '0', 2);
  const otherP = parseToScaledBigInt(raw?.other, '0', 2);
  const totalP = tollP + parkingP + permitP + otherP;
  const other_label = String(raw?.other_label || 'Other Charges').trim().slice(0, 80) || 'Other Charges';

  return {
    toll: paiseToNumber(tollP),
    parking: paiseToNumber(parkingP),
    permit: paiseToNumber(permitP),
    other: paiseToNumber(otherP),
    other_label,
    total: paiseToNumber(totalP),
    total_paise: Number(totalP),
  };
}

export function calculateTripTariff({
  actual_km = 0,
  trip_days = 1,
  min_billing_days = 1,
  tariff_method = 'day_rent',
  day_rent = 0,
  included_km = 250,
  extra_km_rate = 0,
  km_rate = 0,
  min_km_per_day = 250,
  fuel_cost_per_km = 0,
  driver_bata = 0,
  legacy_sub_method = null,
  additional_charges = null,
  vehicle_name = '',
}) {
  const kmP = parseToScaledBigInt(actual_km, '0', 2); // 100ths of km
  const tDaysInt = Math.max(1, Number.isFinite(Number(trip_days)) ? Math.floor(Math.max(1, Number(trip_days))) : 1);
  const minDaysInt = Math.max(1, Number.isFinite(Number(min_billing_days)) ? Math.floor(Math.max(1, Number(min_billing_days))) : 1);
  const chargeableDays = Math.max(tDaysInt, minDaysInt);
  const cDaysBig = BigInt(chargeableDays);

  const rentP = parseToScaledBigInt(day_rent, '0', 2);
  const incKmP = parseToScaledBigInt(included_km, '250', 2);
  const extraRateP = parseToScaledBigInt(extra_km_rate, '0', 2);
  const perKmRateP = parseToScaledBigInt(km_rate, '0', 2);
  const minKmDayP = parseToScaledBigInt(min_km_per_day, '250', 2);
  const fuelRateP = parseToScaledBigInt(fuel_cost_per_km, '0', 2);
  const bataP = parseToScaledBigInt(driver_bata, '0', 2);

  const add = normalizeAdditionalCharges(additional_charges || {});
  const addTotalP = BigInt(add.total_paise);

  let method = String(tariff_method || 'day_rent').trim().toLowerCase();
  if (!['day_rent', 'per_km', 'legacy_fuel'].includes(method)) {
    method = 'day_rent';
  }

  let includedDistP = 0n;
  let minBillableDistP = 0n;
  let billableDistP = kmP;
  let extraDistP = 0n;
  let baseRentalP = 0n;
  let extraKmChargeP = 0n;
  let fuelChargeP = 0n;
  const bataTotalP = bataP * cDaysBig;
  let subtotalP = 0n;
  let finalAmountP = 0n;
  let isManualOverride = false;
  let legacyApplied = null;
  let methodLabel = '';
  let methodExplanation = '';
  let formulaParts = [];
  const explanationLines = [];

  if (vehicle_name) {
    explanationLines.push(`Vehicle: ${vehicle_name}`);
  }

  if (method === 'day_rent') {
    includedDistP = incKmP * cDaysBig;
    extraDistP = kmP > includedDistP ? kmP - includedDistP : 0n;
    baseRentalP = rentP * cDaysBig;
    extraKmChargeP = mulPaise(extraDistP, extraRateP);
    subtotalP = baseRentalP + extraKmChargeP + bataTotalP;
    finalAmountP = subtotalP + addTotalP;

    methodLabel = 'Day-Rent Method (Included KM + Extra KM)';
    explanationLines.push(
      `Total distance: ${formatKmPaise(kmP)} KM`,
      `Included distance: ${formatKmPaise(includedDistP)} KM (${chargeableDays} day(s) × ${formatKmPaise(incKmP)} KM)`,
      `Extra distance: ${formatKmPaise(extraDistP)} KM`,
      `Base rental: ${chargeableDays} × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)}`,
      `Extra KM charges: ${formatKmPaise(extraDistP)} × ${formatIndianCurrency(extraRateP)} = ${formatIndianCurrency(extraKmChargeP)}`,
      `Driver bata: ${chargeableDays} × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)}`
    );

    if (extraDistP > 0n) {
      methodExplanation = `Total distance (${formatKmPaise(kmP)} km) exceeds included limit (${formatKmPaise(includedDistP)} km for ${chargeableDays} chargeable day(s)). Extra KM rate applies ONLY to ${formatKmPaise(extraDistP)} km (included KM are never double-charged).`;
      formulaParts = [
        `(${chargeableDays} day(s) × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)} Base)`,
        `(${formatKmPaise(extraDistP)} extra km × ${formatIndianCurrency(extraRateP)} = ${formatIndianCurrency(extraKmChargeP)})`,
        `(${chargeableDays} day(s) × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)} Bata)`,
      ];
    } else {
      methodExplanation = `Total distance (${formatKmPaise(kmP)} km) is within included limit (${formatKmPaise(includedDistP)} km for ${chargeableDays} chargeable day(s)). No extra KM charge applies.`;
      formulaParts = [
        `(${chargeableDays} day(s) × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)} Base)`,
        '(0 extra km = ₹0.00)',
        `(${chargeableDays} day(s) × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)} Bata)`,
      ];
    }
  } else if (method === 'per_km') {
    minBillableDistP = minKmDayP * cDaysBig;
    includedDistP = minBillableDistP;
    billableDistP = kmP > minBillableDistP ? kmP : minBillableDistP;
    extraDistP = kmP > minBillableDistP ? kmP - minBillableDistP : 0n;
    baseRentalP = mulPaise(billableDistP, perKmRateP);
    extraKmChargeP = 0n;
    subtotalP = baseRentalP + bataTotalP;
    finalAmountP = subtotalP + addTotalP;

    methodLabel = 'Per-Kilometre Method (with Minimum Billing)';
    explanationLines.push(
      `Actual distance: ${formatKmPaise(kmP)} KM`,
      `Minimum billable distance: ${formatKmPaise(minBillableDistP)} KM (${chargeableDays} day(s) × ${formatKmPaise(minKmDayP)} KM)`,
      `Final billable distance: ${formatKmPaise(billableDistP)} KM`,
      `Base amount: ${formatKmPaise(billableDistP)} × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(baseRentalP)}`,
      `Driver bata: ${chargeableDays} × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)}`
    );

    if (kmP < minBillableDistP) {
      methodExplanation = `Actual distance (${formatKmPaise(kmP)} km) is below minimum billable distance (${formatKmPaise(minBillableDistP)} km = ${chargeableDays} day(s) × ${formatKmPaise(minKmDayP)} km). Minimum billing applied.`;
    } else {
      methodExplanation = `Actual distance (${formatKmPaise(kmP)} km) meets or exceeds minimum (${formatKmPaise(minBillableDistP)} km). Billed once on ${formatKmPaise(billableDistP)} km (${formatKmPaise(extraDistP)} km above minimum is already included — no double-charging).`;
    }
    formulaParts = [
      `(${formatKmPaise(billableDistP)} billable km × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(baseRentalP)})`,
      `(${chargeableDays} day(s) × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)} Bata)`,
    ];
  } else {
    includedDistP = incKmP * cDaysBig;
    if (legacy_sub_method === 1 || legacy_sub_method === '1' || legacy_sub_method === 'method_1') {
      legacyApplied = 1;
      isManualOverride = true;
    } else if (legacy_sub_method === 2 || legacy_sub_method === '2' || legacy_sub_method === 'method_2') {
      legacyApplied = 2;
      isManualOverride = true;
    } else {
      legacyApplied = kmP <= includedDistP ? 1 : 2;
      isManualOverride = false;
    }

    if (legacyApplied === 1) {
      baseRentalP = rentP * cDaysBig;
      fuelChargeP = mulPaise(kmP, fuelRateP);
      subtotalP = baseRentalP + fuelChargeP + bataTotalP;
      finalAmountP = subtotalP + addTotalP;
      methodLabel = 'Legacy RTT Method 1: Day Rent + Fuel Cost';
      methodExplanation = `Actual distance (${formatKmPaise(kmP)} km) is within included limit (${formatKmPaise(includedDistP)} km)${isManualOverride ? ' [Manual Override].' : '.'}`;
      explanationLines.push(
        `Total distance: ${formatKmPaise(kmP)} KM (Included limit: ${formatKmPaise(includedDistP)} KM)`,
        `Day rent: ${chargeableDays} × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)}`,
        `Fuel cost: ${formatKmPaise(kmP)} × ${formatIndianCurrency(fuelRateP)} = ${formatIndianCurrency(fuelChargeP)}`,
        `Driver bata: ${chargeableDays} × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)}`
      );
      formulaParts = [
        `(${chargeableDays} day(s) × ${formatIndianCurrency(rentP)} = ${formatIndianCurrency(baseRentalP)} Rent)`,
        `(${formatKmPaise(kmP)} km × ${formatIndianCurrency(fuelRateP)} Fuel = ${formatIndianCurrency(fuelChargeP)})`,
        `(${chargeableDays} day(s) × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)} Bata)`,
      ];
    } else {
      billableDistP = kmP;
      extraDistP = kmP > includedDistP ? kmP - includedDistP : 0n;
      baseRentalP = mulPaise(kmP, perKmRateP);
      subtotalP = baseRentalP + bataTotalP;
      finalAmountP = subtotalP + addTotalP;
      methodLabel = 'Legacy RTT Method 2: Entire Distance × KM Rate';
      methodExplanation = `Actual distance (${formatKmPaise(kmP)} km) exceeds included limit (${formatKmPaise(includedDistP)} km). KM rate applies to entire distance; day rent & fuel are NOT added${isManualOverride ? ' [Manual Override].' : '.'}`;
      explanationLines.push(
        `Total distance: ${formatKmPaise(kmP)} KM (Exceeds ${formatKmPaise(includedDistP)} KM limit)`,
        `Entire KM charge: ${formatKmPaise(kmP)} × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(baseRentalP)}`,
        `Driver bata: ${chargeableDays} × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)}`
      );
      formulaParts = [
        `(${formatKmPaise(kmP)} km entire distance × ${formatIndianCurrency(perKmRateP)}/km = ${formatIndianCurrency(baseRentalP)})`,
        `(${chargeableDays} day(s) × ${formatIndianCurrency(bataP)} = ${formatIndianCurrency(bataTotalP)} Bata)`,
      ];
    }
  }

  if (addTotalP > 0n) {
    explanationLines.push(`Additional charges: ${formatIndianCurrency(addTotalP)}`);
    formulaParts.push(`${formatIndianCurrency(addTotalP)} Additional Charges`);
  }

  explanationLines.push(`Grand Total = ${formatIndianCurrency(finalAmountP)}`);

  return {
    tariff_method: method,
    method_label: methodLabel,
    method_explanation: methodExplanation,
    legacy_applied_method: legacyApplied,
    is_manual_override: isManualOverride,
    trip_days: tDaysInt,
    min_billing_days: minDaysInt,
    chargeable_days: chargeableDays,
    total_distance_km: paiseToNumber(kmP),
    included_distance_km: paiseToNumber(includedDistP),
    min_billable_distance_km: paiseToNumber(minBillableDistP),
    billable_distance_km: paiseToNumber(billableDistP),
    extra_distance_km: paiseToNumber(extraDistP),
    day_rent_per_day: paiseToNumber(rentP),
    included_km_per_day: paiseToNumber(incKmP),
    extra_km_rate: paiseToNumber(extraRateP),
    km_rate: paiseToNumber(perKmRateP),
    min_km_per_day: paiseToNumber(minKmDayP),
    fuel_cost_per_km: paiseToNumber(fuelRateP),
    driver_bata_per_day: paiseToNumber(bataP),
    base_rental: paiseToNumber(baseRentalP),
    base_rental_paise: Number(baseRentalP),
    extra_km_charge: paiseToNumber(extraKmChargeP),
    extra_km_charge_paise: Number(extraKmChargeP),
    fuel_charge: paiseToNumber(fuelChargeP),
    fuel_charge_paise: Number(fuelChargeP),
    driver_bata_total: paiseToNumber(bataTotalP),
    driver_bata_total_paise: Number(bataTotalP),
    additional_charges: add,
    additional_charges_total: paiseToNumber(addTotalP),
    additional_charges_total_paise: Number(addTotalP),
    subtotal: paiseToNumber(subtotalP),
    subtotal_paise: Number(subtotalP),
    final_amount: paiseToNumber(finalAmountP),
    final_amount_paise: Number(finalAmountP),
    formula: `${formulaParts.join(' + ')} = ${formatIndianCurrency(finalAmountP)}`,
    explanation_lines: explanationLines,
  };
}

export function calculateMultiDayTour(daysData = [], minBillingDays = 1, packageAdditionalCharges = null) {
  let totalKmP = 0n;
  let totalIncP = 0n;
  let totalExtraP = 0n;
  let totalBaseP = 0n;
  let totalExtraChgP = 0n;
  let totalFuelP = 0n;
  let totalBataP = 0n;
  let daysSubtotalP = 0n;

  const calculatedDays = daysData.map((day, idx) => {
    const calc = calculateTripTariff({
      actual_km: day.actual_km,
      trip_days: 1,
      min_billing_days: 1,
      tariff_method: day.tariff_method || 'day_rent',
      day_rent: day.day_rent,
      included_km: day.included_km,
      extra_km_rate: day.extra_km_rate,
      km_rate: day.km_rate,
      min_km_per_day: day.min_km_per_day,
      fuel_cost_per_km: day.fuel_cost_per_km,
      driver_bata: day.driver_bata,
      legacy_sub_method: day.legacy_sub_method ?? null,
      additional_charges: day.additional_charges ?? null,
      vehicle_name: day.vehicle_name || '',
    });

    totalKmP += parseToScaledBigInt(calc.total_distance_km, '0', 2);
    totalIncP += parseToScaledBigInt(calc.included_distance_km, '0', 2);
    totalExtraP += parseToScaledBigInt(calc.extra_distance_km, '0', 2);
    totalBaseP += BigInt(calc.base_rental_paise);
    totalExtraChgP += BigInt(calc.extra_km_charge_paise);
    totalFuelP += BigInt(calc.fuel_charge_paise);
    totalBataP += BigInt(calc.driver_bata_total_paise);
    daysSubtotalP += BigInt(calc.final_amount_paise);

    return {
      ...day,
      day_number: day.day_number || idx + 1,
      ...calc,
    };
  });

  const actualDaysCount = calculatedDays.length;
  const minDays = Math.max(1, Number.isFinite(Number(minBillingDays)) ? Math.floor(Math.max(1, Number(minBillingDays))) : 1);
  const extraMinDays = Math.max(0, minDays - actualDaysCount);
  let minDayAdjP = 0n;
  let minDayAdjDetail = '';

  if (extraMinDays > 0 && calculatedDays.length > 0) {
    const ref = calculatedDays[0];
    const refDayP =
      ref.tariff_method === 'per_km'
        ? mulPaise(parseToScaledBigInt(ref.min_km_per_day, '0', 2), parseToScaledBigInt(ref.km_rate, '0', 2))
        : parseToScaledBigInt(ref.day_rent_per_day, '0', 2);
    const refBataP = parseToScaledBigInt(ref.driver_bata_per_day, '0', 2);
    const extraBig = BigInt(extraMinDays);
    minDayAdjP = (refDayP + refBataP) * extraBig;
    totalBaseP += refDayP * extraBig;
    totalBataP += refBataP * extraBig;
    minDayAdjDetail = `${extraMinDays} minimum billing day(s) added: ${extraMinDays} × (${formatIndianCurrency(refDayP)} base + ${formatIndianCurrency(refBataP)} bata)`;
  }

  const pkgAdd = normalizeAdditionalCharges(packageAdditionalCharges || {});
  const pkgAddP = BigInt(pkgAdd.total_paise);
  const finalP = daysSubtotalP + minDayAdjP + pkgAddP;

  return {
    days: calculatedDays,
    days_count: actualDaysCount,
    min_billing_days: minDays,
    chargeable_days: Math.max(actualDaysCount, minDays),
    min_day_adjustment: paiseToNumber(minDayAdjP),
    min_day_adjustment_paise: Number(minDayAdjP),
    min_day_adjustment_detail: minDayAdjDetail,
    total_distance_km: paiseToNumber(totalKmP),
    included_distance_km: paiseToNumber(totalIncP),
    extra_distance_km: paiseToNumber(totalExtraP),
    base_rental: paiseToNumber(totalBaseP),
    base_rental_paise: Number(totalBaseP),
    extra_km_charge: paiseToNumber(totalExtraChgP),
    extra_km_charge_paise: Number(totalExtraChgP),
    fuel_charge: paiseToNumber(totalFuelP),
    fuel_charge_paise: Number(totalFuelP),
    driver_bata_total: paiseToNumber(totalBataP),
    driver_bata_total_paise: Number(totalBataP),
    package_additional_charges: pkgAdd,
    additional_charges_total: paiseToNumber(pkgAddP),
    additional_charges_total_paise: Number(pkgAddP),
    final_amount: paiseToNumber(finalP),
    final_amount_paise: Number(finalP),
  };
}
