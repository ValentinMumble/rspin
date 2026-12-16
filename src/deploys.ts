/**
 * Keeps the page on the newest deploy. Rspin keeps itself on this device with a service worker (sw/sw.js): a new deploy
 * installs in the background, then takes over, and the page reloads into it. At once while nothing was tapped yet, else
 * when it next comes back to the front.
 */
const RELOADED_AT_KEY = 'reloaded-for-deploy-at';
const RELOAD_GAP_MS = 10_000;
const CHECK_GAP_MS = 60_000;

/** Reloads, unless the page did so in the last 10 seconds: a file really missing must not start a loop. */
function reloadForDeploy() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT_KEY) ?? 0) < RELOAD_GAP_MS) return false;
    sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

export function followDeploys() {
  // A page opened before a deploy can ask for files the new one no longer has.
  window.addEventListener('vite:preloadError', event => {
    if (reloadForDeploy()) event.preventDefault();
  });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const workers = navigator.serviceWorker;

  // Back from Spotify's login: a reload now would lose the login.
  let busy = new URLSearchParams(window.location.search).has('code');
  let outdated = false;
  let checkedAt = 0;
  window.addEventListener('pointerdown', () => (busy = true), {capture: true, once: true});

  // The very first install takes over a page that is already the live one.
  let controlled = workers.controller !== null;
  workers.addEventListener('controllerchange', () => {
    if (!controlled) controlled = true;
    else if (busy) outdated = true;
    else reloadForDeploy();
  });
  window.addEventListener('load', async () => {
    try {
      await workers.register('/sw.js');
    } catch {
      // No service worker: the app still works, it needs the network to open.
    }
  });
  // A page can stay open for days: each return to the front looks for a new deploy, at most once a minute.
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    if (outdated) {
      reloadForDeploy();
      return;
    }
    if (Date.now() - checkedAt < CHECK_GAP_MS) return;
    checkedAt = Date.now();
    try {
      await (await workers.getRegistration())?.update();
    } catch {
      // Offline: the next return to the front tries again.
    }
  });
}
