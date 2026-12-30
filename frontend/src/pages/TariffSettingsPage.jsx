import React, { useState } from 'react';
import { Download, Upload, Check, AlertCircle, RotateCcw, BookOpen, Building2, SlidersHorizontal, Info } from 'lucide-react';
import { useSettingsStore } from '../store/useSettingsStore';
import { useVehicleStore } from '../store/useVehicleStore';
import { validateConfigBackup } from '../utils/validators';
import { APP_CONFIG } from '../config/env';
import ConfirmModal from '../components/common/ConfirmModal';
import DestinationManager from '../components/common/DestinationManager';

const MODE_LABELS = {
  local: 'Local Trip',
  one_day: 'One-Day Trip',
  multi_day: 'Multi-Day Tour Package',
};

function parseNullableNum(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export default function TariffSettingsView() {
  const { company, tariffRules, updateCompany, updateTariffRule, replaceSettings, resetSettings } = useSettingsStore();
  const { vehicles, replaceVehicles } = useVehicleStore();

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingImport, setPendingImport] = useState(null);

  const flash = (msg, isErr = false) => {
    if (isErr) {
      setError(msg);
      setTimeout(() => setError(''), 5000);
    } else {
      setNotice(msg);
      setTimeout(() => setNotice(''), 3500);
    }
  };

  const handleExportConfig = () => {
    const data = {
      app: 'Rithish Tours & Travels — Vehicle Distance & Tour Tariff Calculator',
      version: APP_CONFIG.version,
      exported_at: new Date().toISOString(),
      vehicles,
      company,
      tariffRules,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `RTT_Config_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    flash('Configuration backup exported as JSON.');
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > APP_CONFIG.maxImportFileBytes) {
      flash('Backup file is too large (maximum allowed size is 1 MB).', true);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const parsed = JSON.parse(String(evt.target?.result || ''));
        const check = validateConfigBackup(parsed);
        if (!check.ok) {
          flash(`Invalid backup file: ${check.errors.join(' ')}`, true);
          return;
        }
        setPendingImport({ data: parsed, summary: check.summary });
      } catch {
        flash('Could not parse JSON backup file.', true);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const applyPendingImport = () => {
    if (!pendingImport) return;
    const { data, summary } = pendingImport;
    if (summary.vehicleCount > 0) replaceVehicles(data.vehicles);
    if (summary.hasCompany || data.tariffRules) {
      replaceSettings({ company: data.company, tariffRules: data.tariffRules });
    }
    setPendingImport(null);
    flash(`Restored ${summary.vehicleCount} vehicle(s)${summary.hasCompany ? ' and company settings' : ''}.`);
  };

  return (
    <div className="page-wrapper" style={{ maxWidth: '1080px' }}>
      <div style={{ marginBottom: '16px' }}>
        <span className="badge badge-gold" style={{ marginBottom: '4px' }}>Tariff Settings</span>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 800 }}>Central Automatic Charge Rules, Destinations &amp; Branding</h1>
        <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
          Configure default Driver Batta, Toll &amp; Parking estimate allowances once — all three calculator modes apply them automatically without manual daily entry.
        </p>
      </div>

      {notice && <div className="alert-bar alert-success" role="status"><Check size={16} /> <span>{notice}</span></div>}
      {error && <div className="alert-bar alert-error" role="alert"><AlertCircle size={16} /> <span>{error}</span></div>}

      {/* Central Automatic Charge Configuration */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '8px' }}>
          <SlidersHorizontal size={16} color="var(--accent-gold)" />
          <h2 style={{ fontSize: '0.98rem', fontWeight: 700 }}>Central Automatic Charges (Trip-Specific Rules)</h2>
        </div>
        <div className="alert-bar alert-info" style={{ fontSize: '0.78rem', marginBottom: '12px' }}>
          <Info size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <strong>Transparent Estimates:</strong> There is no live third-party toll/parking API integration in this app.
            Leave a field blank to show an explicit &ldquo;unconfigured&rdquo; warning in calculations, or enter your own configurable estimate (or <code>0</code> if none).
            Toll &amp; parking values derived here are labeled as <strong>Estimated</strong> in quotations.
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {['local', 'one_day', 'multi_day'].map((mode) => {
            const rule = tariffRules?.[mode] || {};
            return (
              <div key={mode} className="card-inset">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '9px' }}>
                  <span className="badge badge-gold">{MODE_LABELS[mode]}</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Blank = warning • 0 = explicitly none
                  </span>
                </div>
                <div className="grid-form-auto">
                  <div>
                    <label className="label-text" htmlFor={`tr-method-${mode}`}>Default Method</label>
                    <select
                      id={`tr-method-${mode}`}
                      className="input-field"
                      value={rule.method || 'legacy_fuel'}
                      onChange={(e) => updateTariffRule(mode, { method: e.target.value })}
                    >
                      <option value="legacy_fuel">Auto (≤ Threshold: Day Rent + Fuel | &gt; Threshold: Per-KM)</option>
                      <option value="day_rent">Day Rent + Incl. KM + Extra KM</option>
                      <option value="km_wise">Per-KM Basis</option>
                      <option value="day_rent_fuel">Day Rent + Fuel/KM (Always)</option>
                    </select>
                  </div>
                  <div>
                    <label className="label-text" htmlFor={`tr-rent-${mode}`}>Default Day Rent (₹)</label>
                    <input
                      id={`tr-rent-${mode}`}
                      type="number"
                      min="0"
                      step="50"
                      className="input-field tabular"
                      placeholder="1600"
                      value={rule.day_rent ?? ''}
                      onChange={(e) => updateTariffRule(mode, { day_rent: parseNullableNum(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label className="label-text" htmlFor={`tr-inc-${mode}`}>Threshold / Incl. KM / Day</label>
                    <input
                      id={`tr-inc-${mode}`}
                      type="number"
                      min="0"
                      step="10"
                      className="input-field tabular"
                      placeholder="300"
                      value={rule.included_km ?? ''}
                      onChange={(e) => updateTariffRule(mode, { included_km: parseNullableNum(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label className="label-text" htmlFor={`tr-fuel-${mode}`}>Fuel Charge / KM (₹)</label>
                    <input
                      id={`tr-fuel-${mode}`}
                      type="number"
                      min="0"
                      step="0.5"
                      className="input-field tabular"
                      placeholder="11"
                      value={rule.fuel_cost_per_km ?? ''}
                      onChange={(e) => updateTariffRule(mode, { fuel_cost_per_km: parseNullableNum(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label className="label-text" htmlFor={`tr-extra-${mode}`}>Extra KM Rate (₹)</label>
                    <input
                      id={`tr-extra-${mode}`}
                      type="number"
                      min="0"
                      step="0.5"
                      className="input-field tabular"
                      placeholder="11"
                      value={rule.extra_km_rate ?? ''}
                      onChange={(e) => updateTariffRule(mode, { extra_km_rate: parseNullableNum(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label className="label-text" htmlFor={`tr-kmr-${mode}`}>Default Per-KM Rate (₹)</label>
                    <input
                      id={`tr-kmr-${mode}`}
                      type="number"
                      min="0"
                      step="0.5"
                      className="input-field tabular"
                      placeholder="16"
                      value={rule.km_rate ?? ''}
                      onChange={(e) => updateTariffRule(mode, { km_rate: parseNullableNum(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label className="label-text" htmlFor={`tr-bata-${mode}`}>Default Driver Batta / Day (₹)</label>
                    <input
                      id={`tr-bata-${mode}`}
                      type="number"
                      min="0"
                      step="50"
                      className="input-field tabular"
                      placeholder="200"
                      value={rule.driver_bata_per_day ?? ''}
                      onChange={(e) => updateTariffRule(mode, { driver_bata_per_day: parseNullableNum(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label className="label-text" htmlFor={`tr-toll-mode-${mode}`}>Toll Rule</label>
                    <select
                      id={`tr-toll-mode-${mode}`}
                      className="input-field"
                      value={rule.toll_mode || 'per_trip'}
                      onChange={(e) => updateTariffRule(mode, { toll_mode: e.target.value })}
                    >
                      <option value="per_trip">Fixed per Trip</option>
                      <option value="per_day">Per Day</option>
                      <option value="per_km">Per KM</option>
                    </select>
                  </div>
                  <div>
                    <label className="label-text" htmlFor={`tr-toll-val-${mode}`}>Toll Est. (₹)</label>
                    <input
                      id={`tr-toll-val-${mode}`}
                      type="number"
                      min="0"
                      step="10"
                      className="input-field tabular"
                      placeholder="Not set"
                      value={rule.toll_value ?? ''}
                      onChange={(e) => updateTariffRule(mode, { toll_value: parseNullableNum(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label className="label-text" htmlFor={`tr-park-mode-${mode}`}>Parking Rule</label>
                    <select
                      id={`tr-park-mode-${mode}`}
                      className="input-field"
                      value={rule.parking_mode || 'per_trip'}
                      onChange={(e) => updateTariffRule(mode, { parking_mode: e.target.value })}
                    >
                      <option value="per_trip">Fixed per Trip</option>
                      <option value="per_day">Per Day</option>
                      <option value="per_stop">Per Stop</option>
                    </select>
                  </div>
                  <div>
                    <label className="label-text" htmlFor={`tr-park-val-${mode}`}>Parking Est. (₹)</label>
                    <input
                      id={`tr-park-val-${mode}`}
                      type="number"
                      min="0"
                      step="10"
                      className="input-field tabular"
                      placeholder="Not set"
                      value={rule.parking_value ?? ''}
                      onChange={(e) => updateTariffRule(mode, { parking_value: parseNullableNum(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label className="label-text" htmlFor={`tr-other-val-${mode}`}>Other Charge (₹)</label>
                    <input
                      id={`tr-other-val-${mode}`}
                      type="number"
                      min="0"
                      step="10"
                      className="input-field tabular"
                      placeholder="Optional"
                      value={rule.extra_charge_value ?? ''}
                      onChange={(e) => updateTariffRule(mode, { extra_charge_value: parseNullableNum(e.target.value) })}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Letterhead */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <Building2 size={16} color="var(--accent-gold)" />
            <h2 style={{ fontSize: '0.98rem', fontWeight: 700 }}>Quotation Letterhead &amp; Terms</h2>
          </div>
          <button type="button" className="btn-secondary" style={{ minHeight: '32px', fontSize: '0.76rem', padding: '5px 10px' }} onClick={() => setConfirmReset(true)}>
            <RotateCcw size={13} /> Reset Defaults
          </button>
        </div>

        <div className="grid-form-2" style={{ marginBottom: '10px' }}>
          <div><label className="label-text">Company Name</label><input type="text" className="input-field" value={company.name} onChange={(e) => updateCompany({ name: e.target.value })} /></div>
          <div><label className="label-text">Tagline</label><input type="text" className="input-field" value={company.tagline} onChange={(e) => updateCompany({ tagline: e.target.value })} /></div>
          <div><label className="label-text">Contact Phone / WhatsApp</label><input type="text" className="input-field" value={company.phone} onChange={(e) => updateCompany({ phone: e.target.value })} placeholder="+91 XXXXX XXXXX" /></div>
          <div><label className="label-text">Email</label><input type="email" className="input-field" value={company.email} onChange={(e) => updateCompany({ email: e.target.value })} placeholder="bookings@rithishtoursandtravels.in" /></div>
          <div><label className="label-text">Website</label><input type="text" className="input-field" value={company.website} onChange={(e) => updateCompany({ website: e.target.value })} /></div>
          <div><label className="label-text">Address</label><input type="text" className="input-field" value={company.address} onChange={(e) => updateCompany({ address: e.target.value })} /></div>
        </div>
        <div>
          <label className="label-text">Default Terms &amp; Conditions</label>
          <textarea rows={3} className="input-field" value={company.terms} onChange={(e) => updateCompany({ terms: e.target.value })} style={{ resize: 'vertical' }} />
        </div>
      </div>

      {/* 6-State Predefined & Custom Destination Database */}
      <DestinationManager />

      {/* Formula Reference */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '12px' }}>
          <BookOpen size={16} color="var(--accent-gold)" />
          <h2 style={{ fontSize: '0.98rem', fontWeight: 700 }}>Admin Calculation Rules (Hidden From Customer PDF)</h2>
        </div>
        <div className="grid-form-2">
          <div className="card-inset">
            <span className="badge badge-purple" style={{ marginBottom: '6px' }}>Day Rent + Included KM</span>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5, overflowWrap: 'anywhere' }}>
              <code>(Days × Rent) + max(0, Total KM − Incl. KM) × Extra Rate + Driver Batta + Toll Est. + Parking Est.</code>
            </p>
          </div>
          <div className="card-inset">
            <span className="badge badge-live" style={{ marginBottom: '6px' }}>Per-KM / Day Rent + Fuel</span>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5, overflowWrap: 'anywhere' }}>
              <code>(Total KM × Rate/KM) OR (Days × Rent + KM × Fuel) + Driver Batta + Toll Est. + Parking Est.</code>
            </p>
          </div>
        </div>
      </div>

      {/* Backup */}
      <div className="card">
        <h2 style={{ fontSize: '0.98rem', fontWeight: 700, marginBottom: '8px' }}>Backup &amp; Restore</h2>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
          No permanent database is configured. Vehicle rates, central automatic charge rules, custom destinations, and branding persist in browser <code>localStorage</code>. Export a JSON backup to transfer or safeguard settings.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button type="button" className="btn-primary" onClick={handleExportConfig}>
            <Download size={15} /> Export JSON Config
          </button>
          <label className="btn-secondary" style={{ cursor: 'pointer' }}>
            <Upload size={15} /> Import JSON Config
            <input type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={handleImportFile} />
          </label>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingImport)}
        title="Overwrite Existing Configuration?"
        message={`Import ${pendingImport?.summary.vehicleCount || 0} vehicle(s)${pendingImport?.summary.hasCompany ? ' and company settings' : ''} from the selected JSON file?`}
        confirmLabel="Import & Replace"
        danger={true}
        onCancel={() => setPendingImport(null)}
        onConfirm={applyPendingImport}
      />

      <ConfirmModal
        open={confirmReset}
        title="Reset Company & Central Charge Settings"
        message="Restore default letterhead and clear central automatic charge rules back to unconfigured?"
        confirmLabel="Reset Settings"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => { resetSettings(); setConfirmReset(false); flash('Settings reset.'); }}
      />
    </div>
  );
}
