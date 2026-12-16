import {currentAccessToken} from './spotify';
import type {Album, ArtistRecord, Offer, Owned, SceneKey, Wish} from './types';

// Query values use encodeURIComponent (spaces as %20): a "+" for a space does not survive every proxy.
async function request<T>(path: string, init: RequestInit = {}, withLogin = false): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (withLogin) {
    const token = await currentAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(path, {...init, headers}).catch(() => null);
  if (!response) throw new Error('No connection to Rspin');
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    const message = (data as {error?: string} | null)?.error;
    throw new Error(message ?? `The server answered ${response.ok ? 'with a page' : response.status}`);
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

export async function fetchOffer(artist: string, title: string, format: string) {
  const query = [listOf('artist', [artist]), listOf('title', [title]), listOf('format', [format])].join('&');
  return (await request<{offer: Offer | null}>(`/api/discogs?${query}`)).offer;
}

export async function fetchWishlist() {
  return (await request<{wishes: Wish[]}>('/api/wishlist', {}, true)).wishes;
}

export async function changeWishlist(change: {add?: Wish[]; remove?: string[]}) {
  const init = {method: 'POST', body: JSON.stringify(change)};
  return (await request<{wishes: Wish[]}>('/api/wishlist', init, true)).wishes;
}

/** [album id, album id, strength 0-1, kind] */
export type GalaxyLink = [string, string, number, 'similar' | 'artist'];

export async function fetchGalaxyLinks() {
  return (await request<{links: GalaxyLink[]}>('/api/galaxy')).links;
}
