import React from 'react';
import {
  LayoutDashboard,
  Navigation,
  CalendarDays,
  Car,
  SlidersHorizontal,
  History,
  Compass,
} from 'lucide-react';
import { useSessionHistoryStore } from '../store/useSessionHistoryStore';

const MOBILE_ITEMS = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'sightseeing', label: 'Local', icon: Compass },
  { id: 'oneday', label: '1-Day', icon: Navigation },
  { id: 'multiday', label: 'Multi', icon: CalendarDays },
  { id: 'vehicles', label: 'Fleet', icon: Car },
  { id: 'tariffs', label: 'Rules', icon: SlidersHorizontal },
  { id: 'history', label: 'Saved', icon: History },
];

export default function MobileNav({ activeTab, setActiveTab }) {
  const historyCount = useSessionHistoryStore((s) => s.entries.length);

  return (
    <nav
      aria-label="Mobile navigation"
      className="mobile-bottom-nav no-print"
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        height: 'var(--bottom-nav-height)',
        background: 'var(--header-bg)',
        borderTop: '1px solid var(--border-medium)',
        display: 'flex',
        alignItems: 'stretch',
        justifyContent: 'space-around',
        zIndex: 50,
        padding: '0 2px',
      }}
    >
      {MOBILE_ITEMS.map((item) => {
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
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '2px',
              flex: 1,
              minWidth: 0,
              minHeight: '48px',
              color: isActive ? 'var(--accent-gold)' : 'var(--text-muted)',
              position: 'relative',
              fontSize: '0.64rem',
              fontWeight: isActive ? 700 : 500,
            }}
          >
            {isActive && (
              <span
                style={{
                  position: 'absolute',
                  top: 0,
                  width: '22px',
                  height: '3px',
                  background: 'var(--accent-gold)',
                  borderRadius: '0 0 3px 3px',
                }}
              />
            )}
            <div style={{ position: 'relative' }}>
              <Icon size={17} strokeWidth={isActive ? 2.4 : 1.9} />
              {item.id === 'history' && historyCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: '-5px',
                    right: '-7px',
                    background: 'var(--accent-gold)',
                    color: '#fff',
                    fontSize: '0.56rem',
                    fontWeight: 800,
                    minWidth: '14px',
                    height: '14px',
                    borderRadius: '999px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 3px',
                  }}
                >
                  {historyCount}
                </span>
              )}
            </div>
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
