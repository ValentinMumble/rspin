import {Redis} from '@upstash/redis';
import {HttpError} from './http.js';
import {countTraffic} from './traffic.js';

/** Published albums, by album id. Keys keep the app's first name, Retrospin, so no data moves. */
export const ALBUMS = 'retrospin:albums';
/** Ids of the albums added, changed or taken off, in order: how servers know what to read again (see lists.ts). */
export const ALBUM_CHANGES = 'retrospin:albums-changes';
/** Spotify album ids of the published albums, to spot duplicates quickly. */
export const SPOTIFY_IDS = 'retrospin:spotify-ids';
/** Similar artists of each artist on the timeline (Last.fm's, then Deezer's), as [name, match] pairs. */
export const SIMILAR = 'retrospin:similar';
/** The owner's Discogs collection, as last read. */
export const OWNED = 'retrospin:discogs-owned';
/** Changes each time the kept collection does. */
export const OWNED_STAMP = 'retrospin:discogs-owned-stamp';
/** What the collection is worth, read again once a day. */
export const OWNED_VALUE = 'retrospin:discogs-value';
/** The owner's buy plan (BuyPlan in src/types.ts): written by hand after a check of the shops, which refuse programs. */
export const BUY_PLAN = 'retrospin:buy-plan';
/** A record's cheapest used copy on Discogs, kept for a day. */
export const offerKey = (record: string) => `retrospin:offer:${record}`;
/** What Discogs' members think of each record, by artist and title: [rating, votes, day it was read]. */
export const COMMUNITY = 'retrospin:community';
/** An artist's albums, kept for a month: `artist` is the name and the album it was asked from. */
export const artistKey = (artist: string) => `retrospin:artist:${artist}`;

let client: Redis | null = null;

/** The Upstash Redis client, from the variables Vercel adds when the store is connected. */
export function redis() {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new HttpError(503, 'The album store is not connected yet');
  countTraffic('rspin', url, token);
  // Plain answers: base64, this client's default, is up to a third bigger, and the month's bandwidth is capped.
  client ??= new Redis({url, token, responseEncoding: false});
  return client;
}
