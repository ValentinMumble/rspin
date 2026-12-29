import {ownerKey} from './owner';
import type {
  Album,
  ArtistRecord,
  BuyPlan,
  CollectionValue,
  Community,
  Copy,
  Medium,
  Offer,
  Owned,
  Ratings,
  SceneKey,
  Wish,
} from './types';

export class RequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Query values use encodeURIComponent (spaces as %20): a "+" for a space does not survive every proxy.
async function request<T>(path: string, init: RequestInit = {}, asOwner = false): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  const key = asOwner ? ownerKey() : null;
  if (key) headers.set('Authorization', `Bearer ${key}`);
  const response = await fetch(path, {...init, headers}).catch(() => null);
  if (!response) throw new Error('No connection to Rspin');
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const message = (data as {error?: string} | null)?.error;
    throw new RequestError(
      response.status,
      message ?? `The server answered ${response.ok ? 'with a page' : response.status}`,
    );
  }
  return data as T;
}

export async function fetchAlbums() {
  return (await request<{albums: Album[]}>('/api/albums')).albums;
}

export interface SearchResult {
  spotifyId: string;
  title: string;
  artist: string;
  year: number | null;
  type: string;
  cover: string | null;
  status: 'published' | 'pending' | null;
}

export async function searchAlbums(query: string) {
  return (await request<{results: SearchResult[]}>(`/api/search?q=${encodeURIComponent(query)}`)).results;
}

export function suggestAlbum(input: {spotifyId: string; note: string; year: number | null}) {
  return request<{status: 'published' | 'pending'; album: Album}>(
    '/api/suggest',
    {method: 'POST', body: JSON.stringify(input)},
    true,
  );
}

/** Puts a record of the owner's on the timeline, from one of its pressings on Discogs. */
export async function placeRecord(discogsId: number) {
  const init = {method: 'POST', body: JSON.stringify({discogsId})};
  return (await request<{album: Album}>('/api/suggest', init, true)).album;
}

export interface Suggestion extends Album {
  suggestedAt: string;
}

export async function fetchSuggestions() {
  return (await request<{suggestions: Suggestion[]}>('/api/review', {}, true)).suggestions;
}

export function reviewSuggestion(input: {
  action: 'approve' | 'reject';
  spotifyId: string;
  scene?: SceneKey;
  year?: number;
  note?: string;
}) {
  return request<{status: string; album?: Album}>('/api/review', {method: 'POST', body: JSON.stringify(input)}, true);
}

export interface SimilarArtist {
  name: string;
  match: number;
}

const listOf = (name: string, values: string[]) =>
  values.map(value => `${name}=${encodeURIComponent(value)}`).join('&');

/** The artists similar to each of these, by artist. One with no answer is left out. */
export async function fetchSimilarArtists(artists: string[]) {
  return (await request<{similar: Record<string, SimilarArtist[]>}>(`/api/similar?${listOf('artist', artists)}`))
    .similar;
}

export interface TopAlbum {
  artist: string;
  title: string;
  image: string | null;
}

/** The artist's best-liked album. `near` names artists it sounds like, to tell apart two with the same name. */
export async function fetchTopAlbum(artist: string, near: string[]) {
  const query = [listOf('artist', [artist]), listOf('near', near)].filter(Boolean).join('&');
  return (await request<{album: TopAlbum | null}>(`/api/top-album?${query}`)).album;
}

/** The artist's studio albums, the oldest first. `title` is one of them, to tell apart two with the same name. */
export async function fetchArtist(name: string, title: string) {
  const query = [listOf('name', [name]), listOf('title', [title])].join('&');
  return (await request<{albums: ArtistRecord[]}>(`/api/artist?${query}`)).albums;
}

/** The owner's Discogs collection, or null while the site has no Discogs key. */
export async function fetchOwned(refresh: boolean) {
  return (await request<{records: Owned[] | null}>(`/api/discogs${refresh ? '?refresh=1' : ''}`, {}, true)).records;
}

/** Stars a record of the owner's collection on Discogs, 0 to take them off. */
export function rateOwned(copies: Copy[], rating: number) {
  const body = JSON.stringify({rate: copies, rating});
  return request<{rated: number}>('/api/discogs', {method: 'POST', body}, true);
}

export async function fetchOffer(artist: string, title: string, format: string) {
  const query = [listOf('artist', [artist]), listOf('title', [title]), listOf('format', [format])].join('&');
  return (await request<{offer: Offer | null}>(`/api/discogs?${query}`, {}, true)).offer;
}

/** What Discogs' members think of a record, or null when nobody voted. */
export async function fetchCommunity(artist: string, title: string) {
  const query = [listOf('artist', [artist]), listOf('title', [title])].join('&');
  return (await request<{community: Community | null}>(`/api/discogs?community=1&${query}`, {}, true)).community;
}

/** The same for every record read so far. */
export async function fetchRatings() {
  return (await request<{ratings: Ratings}>('/api/discogs?community=1')).ratings;
}

/** The owner's wishlist, from Discogs, and their buy plan. Null while the site has no Discogs key. */
export function fetchWishlist() {
  return request<{wishes: Wish[] | null; plan: BuyPlan | null}>('/api/wishlist', {}, true);
}

/** Puts a record on the owner's Discogs wantlist, and answers with it as Discogs names it. No medium: any. */
export async function addWant({artist, title}: Wish, format: Medium | null) {
  const init = {method: 'POST', body: JSON.stringify({add: {artist, title}, format})};
  return (await request<{wish: Wish}>('/api/wishlist', init, true)).wish;
}

export function removeWants(releases: number[]) {
  return request<{removed: number}>('/api/wishlist', {method: 'POST', body: JSON.stringify({remove: releases})}, true);
}

/** Says how much the owner wants a record, 0 to 5, on its pressings of their Discogs wantlist. */
export function rateWants(releases: number[], rating: number) {
  const body = JSON.stringify({rate: releases, rating});
  return request<{rated: number}>('/api/wishlist', {method: 'POST', body}, true);
}

/** What the owner's collection is worth on Discogs, or null while the site has no Discogs key. */
export async function fetchCollectionValue() {
  return (await request<{value: CollectionValue | null}>('/api/discogs?value=1', {}, true)).value;
}

/** [album id, album id, strength 0-1, kind] */
export type GalaxyLink = [string, string, number, 'similar' | 'artist'];

export async function fetchGalaxyLinks() {
  return (await request<{links: GalaxyLink[]}>('/api/galaxy')).links;
}
