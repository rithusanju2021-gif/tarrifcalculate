import React from 'react';
import {
  LayoutDashboard,
  Navigation,
  CalendarDays,
  Car,
  SlidersHorizontal,
  History,
  MapPin,
  Compass,
} from 'lucide-react';
import { useSessionHistoryStore } from '../store/useSessionHistoryStore';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', sublabel: 'Overview & Quick Actions', icon: LayoutDashboard },
  { id: 'sightseeing', label: 'Local Sightseeing', sublabel: 'Independent Local Module', icon: Compass },
  { id: 'oneday', label: 'One-Day Trip', sublabel: 'Stops & Day Quotation', icon: Navigation },
  { id: 'multiday', label: 'Multi-Day Tour', sublabel: 'Custom Tour Packages', icon: CalendarDays },
  { id: 'vehicles', label: 'Vehicles', sublabel: 'Names Only (Manual Rates)', icon: Car },
  { id: 'tariffs', label: 'Tariff Settings', sublabel: 'Destinations, Rules & Backup', icon: SlidersHorizontal },
  { id: 'history', label: 'Session History', sublabel: 'Current Tab Quotes', icon: History },
];

export default function Sidebar({ activeTab, setActiveTab }) {
  const historyCount = useSessionHistoryStore((s) => s.entries.length);

  return (
    <aside
      className="desktop-sidebar no-print"
      style={{
        width: 'var(--sidebar-width)',
        background: 'var(--bg-surface)',
        borderRight: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        padding: '18px 12px',
      }}
    >
      <div
        style={{
          fontSize: '0.7rem',
          textTransform: 'uppercase',
          letterSpacing: '0.07em',
          color: 'var(--text-muted)',
          fontWeight: 700,
          padding: '0 10px 10px',
        }}
      >
        Workspace
      </div>

      <nav aria-label="Main navigation" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '11px',
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                background: isActive ? 'var(--accent-gold-subtle)' : 'transparent',
                border: isActive ? '1px solid var(--accent-gold-border)' : '1px solid transparent',
                textAlign: 'left',
                width: '100%',
              }}
            >
              <Icon
                size={18}
                color={isActive ? 'var(--text-gold)' : 'var(--text-secondary)'}
                strokeWidth={isActive ? 2.4 : 1.9}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '0.88rem',
                    fontWeight: isActive ? 700 : 500,
                    color: isActive ? 'var(--text-heading)' : 'var(--text-primary)',
                  }}
                >
                  {item.label}
                </div>
                <div
                  style={{
                    fontSize: '0.71rem',
                    color: 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {item.sublabel}
                </div>
              </div>
              {item.id === 'history' && historyCount > 0 && (
                <span className="badge badge-gold">{historyCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div
        className="card-inset"
        style={{ marginTop: 'auto', fontSize: '0.73rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px', fontWeight: 700, color: 'var(--text-gold)' }}>
          <MapPin size={14} />
          <span>Service Coverage</span>
        </div>
        Tamil Nadu, Kerala &amp; Tirupati (Interstate) + Custom Locations
      </div>
    </aside>
  );
}
