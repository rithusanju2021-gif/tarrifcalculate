import { useState, useEffect, useCallback, useRef } from 'react';
import { checkBackendHealth } from '../services/apiClient';
import { APP_CONFIG } from '../config/env';

/** Manages Render FastAPI health checks with bounded auto-retry during Free-tier cold starts. */
export function useBackendHealth() {
  const [backendStatus, setBackendStatus] = useState({ status: 'checking', latencyMs: null });
  const timerRef = useRef(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const refreshHealth = useCallback(async () => {
    clearTimer();
    setBackendStatus((prev) => ({ ...prev, status: 'checking' }));
    const res = await checkBackendHealth();
    setBackendStatus(res);
  }, []);

  useEffect(() => {
    let active = true;
    let attempt = 0;

    const runCheck = async () => {
      const res = await checkBackendHealth();
      if (!active) return;
      setBackendStatus(res);
      if (res.status === 'sleeping' && attempt < APP_CONFIG.coldStartMaxRetries) {
        attempt += 1;
        timerRef.current = setTimeout(runCheck, APP_CONFIG.coldStartRetryDelayMs);
      }
    };

    runCheck();
    return () => {
      active = false;
      clearTimer();
    };
  }, []);

  return { backendStatus, refreshHealth };
}
