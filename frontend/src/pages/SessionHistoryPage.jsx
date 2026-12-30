import React, { useState } from 'react';
import {
  History,
  ExternalLink,
  Trash2,
  FileDown,
  Copy,
  Check,
  MessageCircle,
  Info,
} from 'lucide-react';
import { useSessionHistoryStore } from '../store/useSessionHistoryStore';
import { useLocalSightseeingStore } from '../store/useLocalSightseeingStore';
import { useOneDayStore } from '../store/useOneDayStore';
import { useMultiDayStore } from '../store/useMultiDayStore';
import ConfirmModal from '../components/common/ConfirmModal';
import {
  downloadQuotationPdf,
  formatINR,
  getWhatsAppText,
  openWhatsAppShare,
} from '../services/exportService';

export default function SessionHistoryView({ setActiveTab, openCalculator }) {
  const { entries, removeEntry, clearHistory } = useSessionHistoryStore();
  const loadSightseeing = useLocalSightseeingStore((s) => s.loadFromHistory);
  const clearSightseeing = useLocalSightseeingStore((s) => s.clearSession);
  const loadOneDay = useOneDayStore((s) => s.loadFromHistory);
  const clearOneDay = useOneDayStore((s) => s.clearSession);
  const loadMultiDay = useMultiDayStore((s) => s.loadFromHistory);
  const clearMultiDay = useMultiDayStore((s) => s.clearSession);

  const [copiedId, setCopiedId] = useState(null);
  const [notice, setNotice] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);

  const handleOpen = (entry) => {
    const goCalc = (mode) => (openCalculator ? openCalculator(mode) : setActiveTab('calculator'));
    if (entry.type === 'local_sightseeing') {
      loadSightseeing(entry.snapshot);
      goCalc('local');
    } else if (entry.type === 'oneday') {
      loadOneDay(entry.snapshot);
      goCalc('one_day');
    } else {
      loadMultiDay(entry.snapshot);
      goCalc('multi_day');
    }
  };

  const handleCopy = async (entry) => {
    if (!entry.exportPayload) return;
    const text = await getWhatsAppText(entry.exportPayload);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      setNotice('Clipboard blocked — use the Open WhatsApp button instead.');
      setTimeout(() => setNotice(''), 3500);
    }
  };

  return (
    <div className="page-wrapper" style={{ maxWidth: '1080px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
        <div>
          <span className="badge badge-manual" style={{ marginBottom: '4px' }}>Session History</span>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 800 }}>Current Tab Calculation History</h1>
          <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>Reopen, compare, download PDF, or share quotations from this session.</p>
        </div>
        <button type="button" className="btn-danger" onClick={() => setConfirmClearAll(true)}>
          <Trash2 size={14} /> Clear Current Session
        </button>
      </div>

      {notice && <div className="alert-bar alert-warn" role="status">{notice}</div>}
      <div className="alert-bar alert-info" style={{ marginBottom: '16px' }}>
        <Info size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong>Refresh:</strong> drafts &amp; session quotes remain. &nbsp;
          <strong>Tab close / browser restart:</strong> active drafts &amp; session quotes below clear automatically (<code>sessionStorage</code>), while configured vehicles &amp; letterhead stay saved (<code>localStorage</code>).
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
          <History size={32} color="var(--accent-gold)" style={{ margin: '0 auto 10px' }} />
          <h3>No calculations saved in this session yet</h3>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '5px' }}>
            Use the One-Day or Multi-Day calculator and click &ldquo;Save to Session History&rdquo;.
          </p>
        </div>
      ) : (
        <div className="grid-cards">
          {entries.map((entry) => (
            <div key={entry.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                <div style={{ minWidth: 0 }}>
                  <span className={`badge ${entry.type === 'local_sightseeing' ? 'badge-live' : entry.type === 'oneday' ? 'badge-gold' : 'badge-purple'}`} style={{ marginBottom: '4px' }}>
                    {entry.type === 'local_sightseeing' ? 'Local Sightseeing' : entry.type === 'oneday' ? 'One-Day' : `Multi-Day (${entry.daysCount || 1}d)`}
                  </span>
                  <h2 style={{ fontSize: '0.96rem', fontWeight: 700, wordBreak: 'break-word' }}>{entry.title}</h2>
                </div>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {new Date(entry.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>

              <div className="card-inset" style={{ fontSize: '0.81rem', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <div><strong>Vehicle:</strong> {entry.vehicleName}</div>
                <div className="tabular"><strong>Distance:</strong> {Number(entry.totalKm || 0).toFixed(2)} km</div>
                <div><strong>Method:</strong> {entry.methodLabel}</div>
                <div className="tabular" style={{ marginTop: '4px', fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-gold)' }}>
                  ₹{formatINR(entry.totalCost)}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', gap: '6px' }}>
                <button type="button" className="btn-primary" style={{ minHeight: '34px', fontSize: '0.76rem', padding: '5px 10px' }} onClick={() => handleOpen(entry)}>
                  <ExternalLink size={13} /> Reopen
                </button>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {entry.exportPayload && (
                    <>
                      <button type="button" className="btn-icon" title="Download PDF" aria-label={`Download PDF for ${entry.title}`} onClick={() => downloadQuotationPdf(entry.exportPayload)}>
                        <FileDown size={14} />
                      </button>
                      <button type="button" className="btn-icon" title="Copy WhatsApp" aria-label={`Copy WhatsApp text for ${entry.title}`} onClick={() => handleCopy(entry)}>
                        {copiedId === entry.id ? <Check size={14} color="var(--accent-emerald)" /> : <Copy size={14} />}
                      </button>
                      <button type="button" className="btn-icon" title="Open WhatsApp" aria-label={`Share ${entry.title} on WhatsApp`} onClick={async () => openWhatsAppShare(await getWhatsAppText(entry.exportPayload), entry.exportPayload.customer?.phone)}>
                        <MessageCircle size={14} color="var(--accent-emerald)" />
                      </button>
                    </>
                  )}
                  <button type="button" className="btn-icon" style={{ color: 'var(--accent-rose)' }} title="Delete entry" onClick={() => setPendingDelete(entry)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Remove History Entry"
        message={`Delete "${pendingDelete?.title}" from this session's history?`}
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => { if (pendingDelete) removeEntry(pendingDelete.id); setPendingDelete(null); }}
      />

      <ConfirmModal
        open={confirmClearAll}
        title="Clear Entire Session Data"
        message="This clears your active One-Day draft, Multi-Day draft, and Session History (sessionStorage). Configured fleet tariffs & letterhead (localStorage) are NOT affected."
        confirmLabel="Clear Session"
        onCancel={() => setConfirmClearAll(false)}
        onConfirm={() => { clearHistory(); clearSightseeing(); clearOneDay(); clearMultiDay(); setConfirmClearAll(false); }}
      />
    </div>
  );
}
