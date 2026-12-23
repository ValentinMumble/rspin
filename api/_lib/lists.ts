import type {Album, Owned} from '../../src/types';
import {recall, remember} from './cache.js';
import {ALBUM_CHANGES, ALBUMS, OWNED, OWNED_STAMP, redis, SIMILAR} from './store.js';

// The big lists, kept in the server's memory and in Vercel's cache. The shared Redis has 10 GB a month for every app, so
// it only sends what changed. A script that writes to one of them directly must note it as the functions here do.

const WEEK = 7 * 24 * 60 * 60;

/** `at`: how many changes the copy holds. */
type KeptAlbums = {at: number; albums: Record<string, Album>};
let albumsKept: KeptAlbums | null = null;

/** Every album of the timeline, by id. */
export async function allAlbums(): Promise<Record<string, Album>> {
  const store = redis();
  const kept = albumsKept ?? (await recall<KeptAlbums>('albums'));
  if (!kept) {
    // The count first: a change made in between is read again next time.
    const at = await store.llen(ALBUM_CHANGES);
    albumsKept = {at, albums: (await store.hgetall<Record<string, Album>>(ALBUMS)) ?? {}};
    await remember('albums', albumsKept, WEEK);
    return albumsKept.albums;
  }
  const changes = await store.lrange<string>(ALBUM_CHANGES, kept.at, -1);
  albumsKept = kept;
  if (changes.length === 0) return kept.albums;
  const ids = [...new Set(changes.map(String))];
  const changed = (await store.hmget<Record<string, Album | null>>(ALBUMS, ...ids)) ?? {};
  const albums = {...kept.albums};
  for (const id of ids) {
    const album = changed[id];
    if (album) albums[id] = album;
    else delete albums[id];
  }
  albumsKept = {at: kept.at + changes.length, albums};
  await remember('albums', albumsKept, WEEK);
  return albums;
}

export async function saveAlbum(album: Album) {
  await redis().hset(ALBUMS, {[album.id]: album});
  await redis().rpush(ALBUM_CHANGES, album.id);
}

export async function removeAlbum(id: string) {
  await redis().hdel(ALBUMS, id);
  await redis().rpush(ALBUM_CHANGES, id);
}

type Similar = Record<string, [string, number][]>;
let similarKept: Similar | null = null;

/** The stored similar artists of these artists. They never change once stored: only the ones not kept yet are read. */
export async function storedSimilar(artists: string[]): Promise<Similar> {
  const kept = similarKept ?? (await recall<Similar>('similar')) ?? {};
  const missing = [...new Set(artists)].filter(artist => !Object.hasOwn(kept, artist));
  similarKept = kept;
  if (missing.length === 0) return kept;
  const read = (await redis().hmget<Record<string, [string, number][] | null>>(SIMILAR, ...missing)) ?? {};
  const found = Object.entries(read).filter((entry): entry is [string, [string, number][]] => entry[1] !== null);
  if (found.length > 0) {
    similarKept = {...kept, ...Object.fromEntries(found)};
    await remember('similar', similarKept, WEEK);
  }
  return similarKept;
}

export type KeptOwned = {records: Owned[]; readAt: string};
let ownedKept: {stamp: string; owned: KeptOwned} | null = null;

/** The owner's collection as last read from Discogs. */
export async function keptOwned(): Promise<KeptOwned | null> {
  const stamp = await redis().get<string>(OWNED_STAMP);
  const kept = ownedKept ?? (await recall<{stamp: string; owned: KeptOwned}>('owned'));
  if (stamp && kept?.stamp === stamp) {
    ownedKept = kept;
    return kept.owned;
  }
  const owned = await redis().get<KeptOwned>(OWNED);
  if (owned && stamp) {
    ownedKept = {stamp, owned};
    await remember('owned', ownedKept, WEEK);
  }
  return owned;
}

export async function keepOwned(owned: KeptOwned) {
  const stamp = crypto.randomUUID();
  await redis().set(OWNED, owned);
  await redis().set(OWNED_STAMP, stamp);
  ownedKept = {stamp, owned};
  await remember('owned', ownedKept, WEEK);
}
