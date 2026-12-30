import React, { useState, useEffect, Suspense, lazy } from 'react';
import AppLayout from './layouts/AppLayout';
import DashboardPage from './pages/DashboardPage';
import ErrorBoundary from './components/common/ErrorBoundary';
import { useBackendHealth } from './hooks/useBackendHealth';
import { safeGetItem, safeSetItem, subscribeStorageError } from './services/storageService';

// Route-level lazy loading keeps initial dashboard bundle lean on Vercel
const UnifiedCalculatorPage = lazy(() => import('./pages/UnifiedCalculatorPage'));
const VehiclesPage = lazy(() => import('./pages/VehiclesPage'));
const TariffSettingsPage = lazy(() => import('./pages/TariffSettingsPage'));
const SessionHistoryPage = lazy(() => import('./pages/SessionHistoryPage'));

const TAB_STORAGE_KEY = 'rtt_active_tab_v2';
const LEGACY_TAB_TO_MODE = {
  sightseeing: 'local',
  oneday: 'one_day',
  multiday: 'multi_day',
};

function PageLoadingFallback() {
  return (
    <div className="page-wrapper" aria-busy="true" aria-label="Loading view">
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div className="skeleton" style={{ width: '38%', height: '24px' }} />
        <div className="skeleton" style={{ width: '100%', height: '14px' }} />
        <div className="skeleton" style={{ width: '82%', height: '14px' }} />
        <div className="skeleton" style={{ width: '100%', height: '140px', marginTop: '6px' }} />
      </div>
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTabState] = useState(() => {
    const saved = safeGetItem('session', TAB_STORAGE_KEY) || 'dashboard';
    return LEGACY_TAB_TO_MODE[saved] ? 'calculator' : saved;
  });
  const [calcMode, setCalcMode] = useState(() => {
    const saved = safeGetItem('session', TAB_STORAGE_KEY);
    return LEGACY_TAB_TO_MODE[saved] || 'one_day';
  });
  const [calcNavNonce, setCalcNavNonce] = useState(0);
  const [storageWarning, setStorageWarning] = useState('');
  const { backendStatus, refreshHealth } = useBackendHealth();

  const setActiveTab = (tab) => {
    if (LEGACY_TAB_TO_MODE[tab]) {
      setCalcMode(LEGACY_TAB_TO_MODE[tab]);
      setCalcNavNonce((n) => n + 1);
      setActiveTabState('calculator');
      safeSetItem('session', TAB_STORAGE_KEY, 'calculator');
      return;
    }
    setActiveTabState(tab);
    safeSetItem('session', TAB_STORAGE_KEY, tab);
  };

  const openCalculator = (mode = 'one_day') => {
    const normalized = ['local', 'one_day', 'multi_day'].includes(mode) ? mode : 'one_day';
    setCalcMode(normalized);
    setCalcNavNonce((n) => n + 1);
    setActiveTabState('calculator');
    safeSetItem('session', TAB_STORAGE_KEY, 'calculator');
  };

  useEffect(() => {
    return subscribeStorageError((msg) => setStorageWarning(msg));
  }, []);

  return (
    <AppLayout
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      backendStatus={backendStatus}
      onRefreshHealth={refreshHealth}
      storageWarning={storageWarning}
    >
      {activeTab === 'dashboard' && (
        <ErrorBoundary key="dashboard">
          <DashboardPage
            setActiveTab={setActiveTab}
            openCalculator={openCalculator}
            backendStatus={backendStatus}
            onRefreshHealth={refreshHealth}
          />
        </ErrorBoundary>
      )}
      <Suspense fallback={<PageLoadingFallback />}>
        {activeTab === 'calculator' && (
          <ErrorBoundary key={`calculator-${calcNavNonce}`}>
            <UnifiedCalculatorPage
              key={`calc-${calcMode}-${calcNavNonce}`}
              initialMode={calcMode}
              onOpenSettings={() => setActiveTab('tariffs')}
              onOpenVehicles={() => setActiveTab('vehicles')}
            />
          </ErrorBoundary>
        )}
        {activeTab === 'vehicles' && (
          <ErrorBoundary key="vehicles">
            <VehiclesPage />
          </ErrorBoundary>
        )}
        {activeTab === 'tariffs' && (
          <ErrorBoundary key="tariffs">
            <TariffSettingsPage />
          </ErrorBoundary>
        )}
        {activeTab === 'history' && (
          <ErrorBoundary key="history">
            <SessionHistoryPage setActiveTab={setActiveTab} openCalculator={openCalculator} />
          </ErrorBoundary>
        )}
      </Suspense>
    </AppLayout>
  );
}
