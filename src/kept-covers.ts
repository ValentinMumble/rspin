import {useEffect} from 'react';
import {smallCover} from './covers';

/** The service worker reads the caches with this name, and leaves them when a new build comes (sw/sw.js). */
const NAME = 'rspin-covers';
/** Once the page has drawn its own covers. */
const LATER = 3000;
const AT_ONCE = 3;

/** Discogs does not let another site read its photos: those are kept unread, which is enough to draw them. */
const readable = (url: string) => !new URL(url).hostname.endsWith('discogs.com');

/** The picture, or null. An unread answer does not say if it is an error: it is drawn once first, to know. */
async function pictureAt(url: string) {
  if (readable(url)) {
    const answer = await fetch(url);
    return answer.ok ? answer : null;
  }
  const image = new Image();
  image.src = url;
  await image.decode();
  return fetch(url, {mode: 'no-cors', cache: 'force-cache'});
}

/** Keeps these covers on the device, and drops the ones of the group that are not in the list any more. */
async function keepCovers(group: string, covers: string[], cancelled: () => boolean) {
  const cache = await caches.open(`${NAME}-${group}`);
  const wanted = new Set(covers.map(cover => new URL(smallCover(cover)).href));
  for (const {url} of await cache.keys()) {
    if (!wanted.delete(url)) await cache.delete(url);
  }
  const missing = [...wanted];
  const worker = async () => {
    for (let url = missing.shift(); url && !cancelled(); url = missing.shift()) {
      try {
        const answer = await pictureAt(url);
        if (answer) await cache.put(url, answer);
      } catch {
        // No connection, not a picture, or no room left: the next visit asks again.
      }
    }
  };
  await Promise.all(Array.from({length: AT_ONCE}, worker));
}

/** Keeps the small covers of a list on this device, to draw them with no connection. Null: the list is not in yet. */
export function useKeptCovers(group: string, covers: (string | null | undefined)[] | null) {
  const list = covers && [...new Set(covers.filter(cover => cover))].sort().join('\n');
  useEffect(() => {
    // The service worker that reads them is only in the build.
    if (!import.meta.env.PROD || list === null || !('caches' in window)) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        await keepCovers(group, list ? list.split('\n') : [], () => cancelled);
      } catch {
        // Storage blocked: covers need the network.
      }
    }, LATER);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [group, list]);
}
