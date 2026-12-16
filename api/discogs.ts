import type {Offer, Owned} from '../src/types';
import {collection, offer} from './_lib/discogs.js';
import {bearerToken, clientIp, handle, HttpError, json} from './_lib/http.js';
import {normalize} from './_lib/names.js';
import {isAdmin} from './_lib/spotify.js';
import {offerKey, OWNED, rateLimit, redis} from './_lib/store.js';

const DAY = 24 * 60 * 60 * 1000;

/** The cheapest used copy of a record. For everyone, and kept for a day: the key has 60 requests a minute. */
async function price(request: Request, params: URLSearchParams) {
  const artist = (params.get('artist') ?? '').trim();
  const title = (params.get('title') ?? '').trim();
  const wanted = params.get('format');
  if (!artist || !title || artist.length > 200 || title.length > 300) throw new HttpError(400, 'Give a record');
  if (!process.env.DISCOGS_TOKEN) return json({offer: null});
  const format = wanted === 'vinyl' ? 'Vinyl' : wanted === 'cd' ? 'CD' : null;
  const store = redis();
  const key = offerKey(`${normalize(artist)}|${normalize(title)}|${format ?? 'any'}`);
  let answer = await store.get<{offer: Offer | null}>(key);
  if (!answer) {
    await rateLimit(`offer:${clientIp(request)}`, 200, 3600);
    answer = {offer: await offer(artist, title, format)};
    await store.set(key, answer, {ex: DAY / 1000});
  }
  return json(answer, {headers: {'Cache-Control': 'public, s-maxage=3600'}});
}

/** The records the owner has. Read again once a day, or now with ?refresh. Null while the site has no Discogs key. */
async function owned(request: Request, refresh: boolean) {
  if (!(await isAdmin(bearerToken(request)))) throw new HttpError(403, "Only the site owner's collection is here");
  if (!process.env.DISCOGS_TOKEN) return json({records: null, readAt: null});
  const store = redis();
  const kept = await store.get<{records: Owned[]; readAt: string}>(OWNED);
  // A collection kept before each format had its day is read again.
  const complete = kept?.records.every(record => 'added' in record);
  if (kept && complete && !refresh && Date.now() - Date.parse(kept.readAt) < DAY) return json(kept);
  const fresh = {records: await collection(), readAt: new Date().toISOString()};
  await store.set(OWNED, fresh);
  return json(fresh);
}

/**
 * GET /api/discogs?artist=&title=&format=vinyl|cd: the cheapest used copy on Discogs.
 * GET /api/discogs: the owner's collection (owner only).
 */
export function GET(request: Request) {
  return handle(async () => {
    const params = new URL(request.url).searchParams;
    return params.has('title') ? price(request, params) : owned(request, params.has('refresh'));
  });
}
