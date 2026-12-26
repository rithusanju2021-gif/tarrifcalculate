import React from 'react';
import { Car, Sun, Moon, RefreshCw, Activity } from 'lucide-react';
import { useThemeStore } from '../store/useThemeStore';
import { APP_CONFIG } from '../config/env';

export default function Header({ backendStatus, onRefreshHealth }) {
  const { theme, toggleTheme } = useThemeStore();

  const statusMeta = {
    online: { label: 'API Online', cls: 'badge-live' },
    sleeping: { label: 'Waking Up', cls: 'badge-gold' },
    offline: { label: 'Fallback', cls: 'badge-manual' },
    checking: { label: 'Checking', cls: 'badge-gold' },
  }[backendStatus?.status || 'checking'] || { label: 'Fallback', cls: 'badge-manual' };

  return (
    <header
      className="no-print"
      style={{
        height: 'var(--header-height)',
        background: 'var(--header-bg)',
        borderBottom: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 14px',
        position: 'sticky',
        top: 0,
        zIndex: 40,
        gap: '8px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
        <div
          style={{
            width: '34px',
            height: '34px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--accent-gold)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: theme === 'dark' ? '#0b1120' : '#ffffff',
            flexShrink: 0,
          }}
        >
          <Car size={18} strokeWidth={2.4} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: '0.95rem',
              fontWeight: 800,
              fontFamily: 'var(--font-heading)',
              color: 'var(--text-heading)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            Rithish <span style={{ color: 'var(--accent-gold)' }}>Tours &amp; Travels</span>
          </div>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Tariff Calculator v{APP_CONFIG.version}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
        <button
          type="button"
          onClick={onRefreshHealth}
          className={`badge ${statusMeta.cls} hide-on-mobile`}
          title={backendStatus?.error || `Latency: ${backendStatus?.latencyMs ?? '-'} ms — Click to refresh`}
          style={{ cursor: 'pointer', padding: '5px 9px' }}
        >
          <Activity size={11} />
          <span>{statusMeta.label}</span>
          {backendStatus?.latencyMs != null && <span>{backendStatus.latencyMs}ms</span>}
          <RefreshCw size={10} />
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="btn-icon"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>
    </header>
  );
}
