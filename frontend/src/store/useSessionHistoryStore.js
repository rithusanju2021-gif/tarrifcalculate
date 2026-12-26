import { create } from 'zustand';
import { safeGetItem, safeSetItem, safeRemoveItem } from '../services/storageService';

const SESSION_HISTORY_KEY = 'rtt_session_history_v2';

function loadSessionHistory() {
  try {
    const raw = safeGetItem('session', SESSION_HISTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore parse errors
  }
  return [];
}

function saveSessionHistory(items) {
  safeSetItem('session', SESSION_HISTORY_KEY, JSON.stringify(items.slice(0, 50)));
}

export const useSessionHistoryStore = create((set, get) => ({
  entries: loadSessionHistory(),

  addEntry: (entry) => {
    const newEntry = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    const next = [newEntry, ...get().entries].slice(0, 50);
    saveSessionHistory(next);
    set({ entries: next });
    return newEntry;
  },

  removeEntry: (id) => {
    const next = get().entries.filter((e) => e.id !== id);
    saveSessionHistory(next);
    set({ entries: next });
  },

  clearHistory: () => {
    safeRemoveItem('session', SESSION_HISTORY_KEY);
    set({ entries: [] });
  },
}));
