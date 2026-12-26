import React, { useState } from 'react';
import { Download, Upload, Check, AlertCircle, RotateCcw, BookOpen, Building2 } from 'lucide-react';
import { useSettingsStore } from '../store/useSettingsStore';
import { useVehicleStore } from '../store/useVehicleStore';
import { validateConfigBackup } from '../utils/validators';
import { APP_CONFIG } from '../config/env';
import ConfirmModal from '../components/common/ConfirmModal';

export default function TariffSettingsView() {
  const { company, updateCompany, replaceSettings, resetSettings } = useSettingsStore();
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
        // Always require explicit confirmation before overwriting existing config!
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
    if (summary.hasCompany) replaceSettings({ company: data.company });
    setPendingImport(null);
    flash(`Restored ${summary.vehicleCount} vehicle(s)${summary.hasCompany ? ' and company settings' : ''}.`);
  };

  return (
    <div className="page-wrapper" style={{ maxWidth: '1040px' }}>
      <div style={{ marginBottom: '16px' }}>
        <span className="badge badge-gold" style={{ marginBottom: '4px' }}>Tariff Settings</span>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 800 }}>Letterhead, Formulas &amp; Config Backup</h1>
        <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
          Customize quotation branding, inspect exact pricing formulas, and safely export/import JSON backups.
        </p>
      </div>

      {notice && <div className="alert-bar alert-success"><Check size={16} /> <span>{notice}</span></div>}
      {error && <div className="alert-bar alert-error"><AlertCircle size={16} /> <span>{error}</span></div>}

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

      {/* Formula Reference */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '12px' }}>
          <BookOpen size={16} color="var(--accent-gold)" />
          <h2 style={{ fontSize: '0.98rem', fontWeight: 700 }}>Tariff Calculation Rules (Exact Paise Precision)</h2>
        </div>
        <div className="grid-cards">
          <div className="card-inset">
            <span className="badge badge-live" style={{ marginBottom: '6px' }}>Method A: Day-Rent</span>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5, overflowWrap: 'anywhere' }}>
              <code>(Days × Rent) + (max(0, Total KM − Included KM) × Extra Rate) + (Days × Bata) + Extra Charges</code>
            </p>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '6px' }}>
              Example (Innova Crysta): 385 km, 300 km incl., ₹4,500 rent, ₹22/km extra, ₹600 bata → ₹4,500 + (85 × ₹22) + ₹600 = <strong>₹6,970.00</strong>.
            </p>
          </div>
          <div className="card-inset">
            <span className="badge badge-purple" style={{ marginBottom: '6px' }}>Method B: Per-KM</span>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5, overflowWrap: 'anywhere' }}>
              <code>(max(Total KM, Min KM × Days) × Rate) + (Days × Bata) + Extra Charges</code>
            </p>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '6px' }}>
              Never charges extra KM twice above the minimum threshold.
            </p>
          </div>
          <div className="card-inset">
            <span className="badge badge-manual" style={{ marginBottom: '6px' }}>Legacy RTT Fuel/KM</span>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              M1 (≤ incl. limit): Rent + (KM × Fuel/KM) + Bata<br />
              M2 (&gt; incl. limit): (Entire KM × KM Rate) + Bata
            </p>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '6px' }}>
              Manual M1/M2 override preserved for legacy quotes.
            </p>
          </div>
        </div>
      </div>

      {/* Persistence Matrix & Backup */}
      <div className="card">
        <h2 style={{ fontSize: '0.98rem', fontWeight: 700, marginBottom: '8px' }}>Backup, Restore &amp; Persistence Guide</h2>
        <div className="desktop-only-table data-table-wrap" style={{ marginBottom: '12px' }}>
          <table className="data-table">
            <thead><tr><th>Event</th><th>Active Drafts &amp; Session Quotes</th><th>Fleet Tariffs &amp; Letterhead</th></tr></thead>
            <tbody>
              <tr><td><strong>Page Refresh</strong></td><td>Persists (<code>sessionStorage</code>)</td><td>Persists (<code>localStorage</code>)</td></tr>
              <tr><td><strong>Tab Closed</strong></td><td>Cleared automatically</td><td>Persists (<code>localStorage</code>)</td></tr>
              <tr><td><strong>Browser Restart</strong></td><td>Cleared</td><td>Persists until reset/cleared</td></tr>
            </tbody>
          </table>
        </div>
        <div className="mobile-only-cards" style={{ marginBottom: '12px', fontSize: '0.8rem' }}>
          <div className="card-inset">
            <strong style={{ color: 'var(--text-heading)' }}>Page Refresh</strong>
            <div style={{ color: 'var(--text-secondary)', marginTop: '2px' }}>Drafts: Persists (<code>sessionStorage</code>) • Fleet &amp; Letterhead: Persists (<code>localStorage</code>)</div>
          </div>
          <div className="card-inset">
            <strong style={{ color: 'var(--text-heading)' }}>Tab Closed</strong>
            <div style={{ color: 'var(--text-secondary)', marginTop: '2px' }}>Drafts: Cleared automatically • Fleet &amp; Letterhead: Persists (<code>localStorage</code>)</div>
          </div>
          <div className="card-inset">
            <strong style={{ color: 'var(--text-heading)' }}>Browser Restart</strong>
            <div style={{ color: 'var(--text-secondary)', marginTop: '2px' }}>Drafts: Cleared • Fleet &amp; Letterhead: Persists until reset/cleared</div>
          </div>
        </div>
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
        message={`Import ${pendingImport?.summary.vehicleCount || 0} vehicle(s)${pendingImport?.summary.hasCompany ? ' and company settings' : ''} from the selected JSON file? This will replace your current saved configuration.`}
        confirmLabel="Import & Replace"
        danger={true}
        onCancel={() => setPendingImport(null)}
        onConfirm={applyPendingImport}
      />

      <ConfirmModal
        open={confirmReset}
        title="Reset Company Settings"
        message="Restore the default quotation letterhead and terms & conditions?"
        confirmLabel="Reset Settings"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => { resetSettings(); setConfirmReset(false); flash('Settings restored to defaults.'); }}
      />
    </div>
  );
}
