import React from 'react';
import { AlertTriangle } from 'lucide-react';
import Header from './Header';
import Sidebar from './Sidebar';
import MobileNav from './MobileNav';

export default function AppLayout({
  activeTab,
  setActiveTab,
  backendStatus,
  onRefreshHealth,
  storageWarning,
  children,
}) {
  return (
    <div className="app-container">
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      <div className="main-content">
        <Header backendStatus={backendStatus} onRefreshHealth={onRefreshHealth} />

        {storageWarning && (
          <div className="alert-bar alert-warn no-print" style={{ margin: '10px 16px 0' }} role="alert">
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{storageWarning}</span>
          </div>
        )}

        <main style={{ flex: 1, minHeight: 0, minWidth: 0 }}>{children}</main>
      </div>

      <MobileNav activeTab={activeTab} setActiveTab={setActiveTab} />
    </div>
  );
}
