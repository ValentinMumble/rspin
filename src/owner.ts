/**
 * Rspin is private: the server answers only to its owner's key (OWNER_KEY). The owner opens the site once as
 * /#owner=<key>, or pastes the key on the lock screen: it is kept in this browser and sent with each request.
 */
const KEY = 'retrospin.owner';

function stored() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

let current = stored();
const listeners = new Set<() => void>();

export const ownerKey = () => current;

let refused = false;

/** The server did not take the last key. */
export const wasRefused = () => refused;

/** Locks the site: the server does not take this key. */
export function refuseOwnerKey() {
  refused = true;
  setOwnerKey(null);
}

/** Null locks the site in this browser. */
export function setOwnerKey(key: string | null) {
  current = key;
  try {
    if (key) localStorage.setItem(KEY, key);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the key lasts until the next reload.
  }
  for (const listener of listeners) listener();
}

/** For the page to change when the key does. */
export function onOwnerKey(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Keeps the key from a #owner=... address and takes it out of the address bar. */
export function captureOwnerKey() {
  const match = /^#owner=(.+)$/.exec(window.location.hash);
  if (!match) return;
  setOwnerKey(decodeURIComponent(match[1]));
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
}
