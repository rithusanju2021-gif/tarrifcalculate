/** Safe browser storage helper that captures errors cleanly instead of crashing. */

let lastStorageError = '';
const listeners = new Set();

function notify(errMsg) {
  lastStorageError = errMsg;
  listeners.forEach((fn) => {
    try {
      fn(lastStorageError);
    } catch {
      // ignore subscriber failure
    }
  });
}

export function subscribeStorageError(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getLastStorageError() {
  return lastStorageError;
}

export function safeGetItem(kind, key) {
  try {
    const store = kind === 'session' ? window.sessionStorage : window.localStorage;
    return store.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(kind, key, value) {
  try {
    const store = kind === 'session' ? window.sessionStorage : window.localStorage;
    store.setItem(key, value);
    if (lastStorageError) notify('');
    return true;
  } catch (err) {
    const msg =
      err?.name === 'QuotaExceededError'
        ? `Browser ${kind}Storage is full — changes remain active in memory until you clear old data.`
        : `Browser ${kind}Storage is unavailable (private mode or blocked). Changes remain active in memory only.`;
    notify(msg);
    return false;
  }
}

export function safeRemoveItem(kind, key) {
  try {
    const store = kind === 'session' ? window.sessionStorage : window.localStorage;
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
