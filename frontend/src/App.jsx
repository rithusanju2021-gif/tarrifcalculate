import React, { useState, useEffect, Suspense, lazy } from 'react';
import AppLayout from './layouts/AppLayout';
import DashboardPage from './pages/DashboardPage';
import ErrorBoundary from './components/common/ErrorBoundary';
import { useBackendHealth } from './hooks/useBackendHealth';
import { safeGetItem, safeSetItem, subscribeStorageError } from './services/storageService';

// Route-level lazy loading keeps initial dashboard bundle lean on Vercel
const LocalSightseeingPage = lazy(() => import('./pages/LocalSightseeingPage'));
const OneDayTripPage = lazy(() => import('./pages/OneDayTripPage'));
const MultiDayTourPage = lazy(() => import('./pages/MultiDayTourPage'));
const VehiclesPage = lazy(() => import('./pages/VehiclesPage'));
const TariffSettingsPage = lazy(() => import('./pages/TariffSettingsPage'));
const SessionHistoryPage = lazy(() => import('./pages/SessionHistoryPage'));

const TAB_STORAGE_KEY = 'rtt_active_tab_v2';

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
  const [activeTab, setActiveTabState] = useState(() => safeGetItem('session', TAB_STORAGE_KEY) || 'dashboard');
  const [storageWarning, setStorageWarning] = useState('');
  const { backendStatus, refreshHealth } = useBackendHealth();

  const setActiveTab = (tab) => {
    setActiveTabState(tab);
    safeSetItem('session', TAB_STORAGE_KEY, tab);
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
            backendStatus={backendStatus}
            onRefreshHealth={refreshHealth}
          />
        </ErrorBoundary>
      )}
      <Suspense fallback={<PageLoadingFallback />}>
        {activeTab === 'sightseeing' && (
          <ErrorBoundary key="sightseeing">
            <LocalSightseeingPage />
          </ErrorBoundary>
        )}
        {activeTab === 'oneday' && (
          <ErrorBoundary key="oneday">
            <OneDayTripPage />
          </ErrorBoundary>
        )}
        {activeTab === 'multiday' && (
          <ErrorBoundary key="multiday">
            <MultiDayTourPage />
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
            <SessionHistoryPage setActiveTab={setActiveTab} />
          </ErrorBoundary>
        )}
      </Suspense>
    </AppLayout>
  );
}
