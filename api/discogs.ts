import type {CollectionValue, Community, Copy, Offer, Ratings} from '../src/types';
import {collection, collectionValue, communityRating, offer, rateCopies} from './_lib/discogs.js';
import {clientIp, handle, HttpError, json, readJson} from './_lib/http.js';
import {keepOwned, keptOwned} from './_lib/lists.js';
import {normalize} from './_lib/names.js';
import {isOwner} from './_lib/owner.js';
import {COMMUNITY, offerKey, OWNED_VALUE, rateLimit, redis} from './_lib/store.js';

const DAY = 24 * 60 * 60 * 1000;

/** The record a request is about. */
function recordIn(params: URLSearchParams) {
  const artist = (params.get('artist') ?? '').trim();
  const title = (params.get('title') ?? '').trim();
  if (!artist || !title || artist.length > 200 || title.length > 300) throw new HttpError(400, 'Give a record');
  return {artist, title};
}

/**
 * Visitors' questions to Discogs: so many for one of them, and for all of them together, as the key has 60 requests a
 * minute and one question takes up to 5. The rest is the owner's.
 */
async function askDiscogs(kind: string, request: Request) {
  if (isOwner(request)) return;
  await rateLimit(`${kind}:${clientIp(request)}`, 200, 3600);
  await rateLimit('discogs:all', 8, 60);
}

type Rated = [rating: number, votes: number, day: number];
const today = () => Math.floor(Date.now() / DAY);

/** What Discogs' members think of every record read so far, for Discover. */
async function ratings() {
  const known = (await redis().hgetall<Record<string, Rated>>(COMMUNITY)) ?? {};
  const voted = Object.entries(known).filter(([, [, votes]]) => votes > 0);
  const answer: Ratings = Object.fromEntries(voted.map(([key, [rating, votes]]) => [key, [rating, votes]]));
  const headers = {'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800'};
  return json({ratings: answer}, {headers});
}

/** What Discogs' members think of a record. For everyone, and read again after a month, or a day when nobody voted. */
async function community(request: Request, params: URLSearchParams) {
  const {artist, title} = recordIn(params);
  if (!process.env.DISCOGS_TOKEN) return json({community: null});
  const store = redis();
  const key = `${normalize(artist)}|${normalize(title)}`;
  let known = await store.hget<Rated>(COMMUNITY, key);
  if (!known || today() - known[2] >= (known[1] > 0 ? 30 : 1)) {
    await askDiscogs('community', request);
    const fresh = await communityRating(artist, title);
    known = [fresh?.rating ?? 0, fresh?.votes ?? 0, today()];
    await store.hset(COMMUNITY, {[key]: known});
  }
  const [rating, votes] = known;
  const answer: Community | null = votes > 0 ? {rating, votes} : null;
  return json({community: answer}, {headers: {'Cache-Control': 'public, s-maxage=86400'}});
}

/** The cheapest used copy of a record. For everyone, and kept for a day: the key has 60 requests a minute. */
async function price(request: Request, params: URLSearchParams) {
  const {artist, title} = recordIn(params);
  const wanted = params.get('format');
  if (!process.env.DISCOGS_TOKEN) return json({offer: null});
  const format = wanted === 'vinyl' ? 'Vinyl' : wanted === 'cd' ? 'CD' : null;
  const store = redis();
  const key = offerKey(`${normalize(artist)}|${normalize(title)}|${format ?? 'any'}`);
  let answer = await store.get<{offer: Offer | null}>(key);
  if (!answer) {
    await askDiscogs('offer', request);
    answer = {offer: await offer(artist, title, format)};
    await store.set(key, answer, {ex: DAY / 1000});
  }
  return json(answer, {headers: {'Cache-Control': 'public, s-maxage=3600'}});
}

/** The records the owner has. Read again once a day, or now with ?refresh. Null while the site has no Discogs key. */
async function owned(request: Request, refresh: boolean) {
  if (!isOwner(request)) throw new HttpError(403, "Only the site owner's collection is here");
  if (!process.env.DISCOGS_TOKEN) return json({records: null, readAt: null});
  const kept = await keptOwned();
  // A collection kept before records had their stars and copies is read again.
  const complete = kept?.records.every(record => 'copies' in record);
  if (kept && complete && !refresh && Date.now() - Date.parse(kept.readAt) < DAY) return json(kept);
  const fresh = {records: await collection(), readAt: new Date().toISOString()};
  await keepOwned(fresh);
  return json(fresh);
}

const isCopy = (value: unknown): value is Copy =>
  [(value as Copy)?.id, (value as Copy)?.instance, (value as Copy)?.folder].every(Number.isSafeInteger);

/** Stars a record on Discogs, then in the kept collection, which is read from Discogs once a day only. */
async function rate(copies: Copy[], rating: number) {
  await rateCopies(copies, rating);
  const kept = await keptOwned();
  if (kept) {
    const rated = new Set(copies.map(({instance}) => instance));
    const records = kept.records.map(record =>
      record.copies?.some(({instance}) => rated.has(instance)) ? {...record, rating} : record,
    );
    await keepOwned({...kept, records});
  }
  return json({rated: copies.length});
}

/** What the owner's collection is worth. Read again once a day. Null while the site has no Discogs key. */
async function value(request: Request) {
  if (!isOwner(request)) throw new HttpError(403, "Only the site owner's collection is here");
  if (!process.env.DISCOGS_TOKEN) return json({value: null});
  const store = redis();
  const kept = await store.get<{value: CollectionValue; readAt: string}>(OWNED_VALUE);
  if (kept && Date.now() - Date.parse(kept.readAt) < DAY) return json(kept);
  const fresh = {value: await collectionValue(), readAt: new Date().toISOString()};
  await store.set(OWNED_VALUE, fresh);
  return json(fresh);
}

/**
 * GET /api/discogs?artist=&title=&format=vinyl|cd: the cheapest used copy on Discogs.
 * GET /api/discogs?community&artist=&title=: what Discogs' members think of a record.
 * GET /api/discogs?community: the same for every record read so far.
 * GET /api/discogs: the owner's collection (owner only).
 * GET /api/discogs?value: what it is worth (owner only).
 */
export function GET(request: Request) {
  return handle(async () => {
    const params = new URL(request.url).searchParams;
    if (params.has('community')) return params.has('title') ? community(request, params) : ratings();
    if (params.has('title')) return price(request, params);
    return params.has('value') ? value(request) : owned(request, params.has('refresh'));
  });
}

/** POST /api/discogs { rate: [{ id, instance, folder }], rating: 0 to 5 }: stars a record of the collection (owner only). */
export function POST(request: Request) {
  return handle(async () => {
    if (!isOwner(request)) throw new HttpError(403, 'Only the site owner can rate these records');
    const {rate: copies, rating} = await readJson(request);
    const isRating = Number.isInteger(rating) && (rating as number) >= 0 && (rating as number) <= 5;
    if (!isRating || !Array.isArray(copies) || copies.length === 0 || copies.length > 20 || !copies.every(isCopy)) {
      throw new HttpError(400, 'Not a rating');
    }
    return rate(copies, rating as number);
  });
}
