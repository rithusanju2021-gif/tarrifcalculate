import React, { useState, useEffect, useCallback } from 'react';
import { AlertTriangle } from 'lucide-react';
import Header from './components/layout/Header';
import Sidebar from './components/layout/Sidebar';
import MobileNav from './components/layout/MobileNav';
import DashboardOverview from './components/dashboard/DashboardOverview';
import OneDayCalculator from './components/oneday/OneDayCalculator';
import MultiDayCalculator from './components/multiday/MultiDayCalculator';
import VehicleManager from './components/vehicles/VehicleManager';
import TariffSettingsView from './components/settings/TariffSettingsView';
import SessionHistoryView from './components/history/SessionHistoryView';
import ErrorBoundary from './components/shared/ErrorBoundary';
import { checkBackendHealth } from './api/client';
import { safeGetItem, safeSetItem, subscribeStorageError } from './utils/storage';

const TAB_STORAGE_KEY = 'rtt_active_tab_v2';

export default function App() {
  const [activeTab, setActiveTabState] = useState(() => safeGetItem('session', TAB_STORAGE_KEY) || 'dashboard');
  const [backendStatus, setBackendStatus] = useState({ status: 'checking', latencyMs: null });
  const [storageWarning, setStorageWarning] = useState('');

  const setActiveTab = (tab) => {
    setActiveTabState(tab);
    safeSetItem('session', TAB_STORAGE_KEY, tab);
  };

  const refreshHealth = useCallback(async () => {
    setBackendStatus((prev) => ({ ...prev, status: 'checking' }));
    const res = await checkBackendHealth();
    setBackendStatus(res);
  }, []);

  useEffect(() => {
    let active = true;
    checkBackendHealth().then((res) => {
      if (active) setBackendStatus(res);
    });
    const unsub = subscribeStorageError((msg) => setStorageWarning(msg));
    return () => {
      active = false;
      unsub();
    };
  }, []);

  return (
    <div className="app-container">
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      <div className="main-content">
        <Header backendStatus={backendStatus} onRefreshHealth={refreshHealth} />

        {storageWarning && (
          <div className="alert-bar alert-warn no-print" style={{ margin: '10px 16px 0' }} role="alert">
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{storageWarning}</span>
          </div>
        )}

        <main style={{ flex: 1, minHeight: 0 }}>
          {activeTab === 'dashboard' && (
            <ErrorBoundary key="dashboard">
              <DashboardOverview
                setActiveTab={setActiveTab}
                backendStatus={backendStatus}
                onRefreshHealth={refreshHealth}
              />
            </ErrorBoundary>
          )}
          {activeTab === 'oneday' && (
            <ErrorBoundary key="oneday">
              <OneDayCalculator />
            </ErrorBoundary>
          )}
          {activeTab === 'multiday' && (
            <ErrorBoundary key="multiday">
              <MultiDayCalculator />
            </ErrorBoundary>
          )}
          {activeTab === 'vehicles' && (
            <ErrorBoundary key="vehicles">
              <VehicleManager />
            </ErrorBoundary>
          )}
          {activeTab === 'tariffs' && (
            <ErrorBoundary key="tariffs">
              <TariffSettingsView />
            </ErrorBoundary>
          )}
          {activeTab === 'history' && (
            <ErrorBoundary key="history">
              <SessionHistoryView setActiveTab={setActiveTab} />
            </ErrorBoundary>
          )}
        </main>
      </div>

      <MobileNav activeTab={activeTab} setActiveTab={setActiveTab} />
    </div>
  );
}
