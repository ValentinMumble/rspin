// Keeps Rspin on this device, so it opens at once, and with no network at all. The last albums are kept in IndexedDB.
// Calls to /api/ always go to the network. The page keeps the covers of the records you own and want in caches of their
// own (src/kept-covers.ts), read here first.
//
// The build writes this file into dist/sw.js with its own id and the list of its files (see vite.config.ts), so each
// deploy is a new service worker: the browser installs it in the background, it keeps the new page and files (those
// that did not change are copied from the build before), then takes over and drops the old ones. The page reloads into
// it (see src/main.tsx).

const BUILD = '__BUILD__';
const FILES = [/* FILES */];
const CACHE = `rspin-${BUILD}`;
const PAGE = '/';
const COVERS = 'rspin-covers';
/** A cover slower than this is drawn from the small one kept, in milliseconds. */
const SLOW = 4000;

/** The /assets/ files a page names: its script, its stylesheet and the chunks it loads first. */
const assetsOf = html => [...html.matchAll(/\/assets\/[^"']+/g)].map(match => match[0]);

/** A file of this build: from the copy an earlier build kept (a file's name changes with its content), else fetched. */
async function keepFile(cache, file) {
  const response = (await caches.match(file)) ?? (await fetch(file));
  if (!response.ok) throw new Error(`${file} answered ${response.status}`);
  await cache.put(file, response);
}

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = await fetch(PAGE, {cache: 'no-cache'});
      if (!page.ok || page.redirected) throw new Error(`The page answered ${page.status}`);
      // A page of a newer deploy than this file: that deploy's own service worker installs instead.
      if (!assetsOf(await page.clone().text()).every(file => FILES.includes(file))) throw new Error('Another build');
      await cache.put(PAGE, page);
      await Promise.all(FILES.map(file => keepFile(cache, file)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name !== CACHE && !name.startsWith(COVERS)) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

/** The kept page. */
async function openPage(request) {
  return (await (await caches.open(CACHE)).match(PAGE)) ?? fetch(request);
}

/** A file under /assets/: the kept copy, else the network's, kept for next time (the fonts of the other pairings). */
async function assetFile(request) {
  const {pathname} = new URL(request.url);
  const cache = await caches.open(CACHE);
  const kept = await cache.match(pathname);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) await cache.put(pathname, response.clone());
  return response;
}

/** A picture from another site: the kept one, else the network's, else the kept small one of the same cover. */
async function coverFile(request) {
  const keptAs = url => caches.match(url, {ignoreVary: true});
  const kept = await keptAs(request.url);
  if (kept) return kept;
  const answer = fetch(request);
  // Spotify names the size in the address. Its largest (82c1) is drawn over the medium one: never the small one there.
  const smallUrl = request.url.replace(/ab67616d0000(?!82c1)[0-9a-f]{4}/, 'ab67616d00001e02');
  const small = smallUrl === request.url ? undefined : await keptAs(smallUrl);
  if (!small) return answer;
  const late = new Promise(resolve => setTimeout(resolve, SLOW, small));
  return Promise.race([answer.catch(() => small), late]);
}

self.addEventListener('fetch', event => {
  const {request} = event;
  const url = new URL(request.url);
  if ('image' === request.destination && url.origin !== self.location.origin) event.respondWith(coverFile(request));
  if ('GET' !== request.method || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if ('navigate' === request.mode && PAGE === url.pathname) event.respondWith(openPage(request));
  else if (url.pathname.startsWith('/assets/')) event.respondWith(assetFile(request));
});
