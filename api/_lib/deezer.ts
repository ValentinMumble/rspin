/**
 * Similar artists and their best-liked albums, from Deezer's public API (no key). Last.fm gave them until it kept
 * its API for Pro subscribers, on 1 December 2026.
 */
import {HttpError} from './http.js';
import {normalize, tidy} from './names.js';

/** Album names that are not studio albums: best-ofs, live records, reissue bundles. */
const NOT_AN_ALBUM =
  /best of|greatest|hits|collection|anthology|\blive\b|essential|singles|definitive|gold|the very|platinum|unplugged|soundtrack|b-sides|rarities|demos|sessions|remix|mixed|complete|\bbox\b/i;

/** Deezer takes 50 requests every 5 seconds: past that, wait and ask again. */
const TOO_MANY = 4;
const TRIES = 4;

async function deezer<T>(route: string): Promise<T[]> {
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(`https://api.deezer.com/${route}`, {
      headers: {'User-Agent': 'rspin/0.1 (https://rspin.vumble.dev)'},
      signal: AbortSignal.timeout(8000),
    });
    // Deezer answers 200 even when it refuses, with an error in place of the data.
    const answer = (await response.json()) as {data?: T[]; error?: {code?: number}};
    if (answer.data) return answer.data;
    if (answer.error?.code !== TOO_MANY || attempt === TRIES) {
      throw new HttpError(503, 'Deezer is busy, try again in a minute');
    }
    await new Promise(resolve => setTimeout(resolve, attempt * 1500));
  }
}

interface DeezerArtist {
  id: number;
  name: string;
  nb_fan: number;
}

interface DeezerAlbum {
  title: string;
  record_type: string;
  fans: number;
  cover_medium: string | null;
}

export interface SimilarArtist {
  name: string;
  match: number;
}

export interface TopAlbum {
  artist: string;
  title: string;
  image: string | null;
}

const related = (id: number) => deezer<DeezerArtist>(`artist/${id}/related?limit=40`);

/**
 * The artist of that name with the most fans. Two bands can share a name (Harmonia): with `near`, artists this one
 * should sound like, the one Deezer relates to them wins.
 */
async function findArtist(name: string, near: string[] = []) {
  const wanted = normalize(name);
  const found = (await deezer<DeezerArtist>(`search/artist?q=${encodeURIComponent(name)}&limit=15`))
    .filter(artist => normalize(artist.name) === wanted)
    .sort((first, second) => second.nb_fan - first.nb_fan)
    .slice(0, 4);
  if (found.length < 2 || near.length === 0) return found[0] ?? null;
  const company = new Set(near.map(normalize));
  const shared = await Promise.all(
    found.map(async artist => (await related(artist.id)).filter(other => company.has(normalize(other.name))).length),
  );
  return found[shared.indexOf(Math.max(...shared))];
}

/** Artists like this one, the closest first. Deezer gives an order, not a score: it becomes one from 1 to 0.2. */
export async function similarArtists(name: string): Promise<SimilarArtist[]> {
  const artist = await findArtist(name);
  if (!artist) return [];
  const list = await related(artist.id);
  return list.map((other, index) => ({name: other.name, match: 1 - (0.8 * index) / list.length}));
}

/** Covers of the artist's albums, by title (see coverKey), the most popular edition's. */
export async function albumCovers(name: string, titles: string[]) {
  const wanted = normalize(name);
  const known = new Set(titles.map(coverKey));
  const artists = (await deezer<DeezerArtist>(`search/artist?q=${encodeURIComponent(name)}&limit=15`))
    .filter(artist => normalize(artist.name) === wanted)
    .sort((first, second) => second.nb_fan - first.nb_fan)
    .slice(0, 4);
  let best = new Map<string, string>();
  // Bands can share a name: the one with the most of these albums is the right one.
  for (const artist of artists) {
    const covers = new Map<string, string>();
    const albums = await deezer<DeezerAlbum>(`artist/${artist.id}/albums?limit=200`);
    for (const album of albums.sort((first, second) => second.fans - first.fans)) {
      const key = coverKey(album.title);
      if (album.cover_medium && known.has(key) && !covers.has(key)) covers.set(key, album.cover_medium);
    }
    if (covers.size > best.size) best = covers;
  }
  return best;
}

/** "P.D.A." and "PDA" are one album. */
export const coverKey = (title: string) => normalize(title).replace(/ /g, '');

/** The artist's studio album the most people like. */
export async function topAlbum(name: string, near: string[]): Promise<TopAlbum | null> {
  const artist = await findArtist(name, near);
  if (!artist) return null;
  const albums = (await deezer<DeezerAlbum>(`artist/${artist.id}/albums?limit=100`)).filter(
    album => album.record_type === 'album' && !NOT_AN_ALBUM.test(album.title),
  );
  if (albums.length === 0) return null;
  const best = albums.reduce((top, album) => (album.fans > top.fans ? album : top));
  return {artist: artist.name, title: tidy(best.title) || best.title, image: best.cover_medium};
}
