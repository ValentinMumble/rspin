/** From MusicBrainz: an artist's country (Spotify has none) and studio albums, with the years they first came out. */
import {HttpError} from './http.js';
import {normalize, tidy} from './names.js';

const AGENT = 'rspin/0.1 (https://rspin.vumble.dev)';

async function get<T>(path: string, params: Record<string, string>, tries = 2): Promise<T | null> {
  const url = `https://musicbrainz.org/ws/2/${path}?${new URLSearchParams({...params, fmt: 'json'})}`;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const response = await fetch(url, {headers: {'User-Agent': AGENT, Accept: 'application/json'}});
    if (response.status === 503) {
      await new Promise(resolve => setTimeout(resolve, 1200));
      continue;
    }
    return response.ok ? ((await response.json()) as T) : null;
  }
  return null;
}

interface Artist {
  name?: string;
  score?: number;
  country?: string;
  area?: {'iso-3166-1-codes'?: string[]};
}

function countryOf(artist: Artist | null) {
  return artist?.country ?? artist?.area?.['iso-3166-1-codes']?.[0] ?? null;
}

/** Best effort: null when unsure. Surer with the artist's Spotify id. */
export async function artistCountry(spotifyArtistId: string | null, name: string, normalize: (text: string) => string) {
  try {
    const link =
      spotifyArtistId &&
      (await get<{relations?: {artist?: {id: string}}[]}>('url', {
        resource: `https://open.spotify.com/artist/${spotifyArtistId}`,
        inc: 'artist-rels',
      }));
    const mbid = link && link.relations?.find(relation => relation.artist)?.artist?.id;
    if (mbid) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      const country = countryOf(await get<Artist>(`artist/${mbid}`, {}));
      if (country) return country;
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
    const found = await get<{artists?: Artist[]}>('artist', {
      query: `artist:"${name.replace(/"/g, '')}"`,
      limit: '5',
    });
    const match = found?.artists?.find(
      artist => (artist.score ?? 0) >= 90 && normalize(artist.name ?? '') === normalize(name) && countryOf(artist),
    );
    return countryOf(match ?? null);
  } catch {
    return null;
  }
}

interface ReleaseGroup {
  id: string;
  title: string;
  disambiguation?: string;
  'first-release-date'?: string;
  'artist-credit'?: {name: string; joinphrase?: string; artist: {id: string; name: string}}[];
}

export interface ArtistAlbum {
  /** MusicBrainz's id of the album (its "release group": every edition of it). */
  id: string;
  artist: string;
  title: string;
  year: number | null;
}

/** Soundtracks stay in: some are albums like any other (Pink Floyd's More). */
const NOT_STUDIO = [
  'live',
  'compilation',
  'remix',
  'demo',
  'interview',
  'spokenword',
  'audiobook',
  'dj-mix',
  'mixtape/street',
];
const STUDIO = `primarytype:album AND status:official ${NOT_STUDIO.map(type => `AND NOT secondarytype:"${type}"`).join(' ')}`;

const quoted = (text: string) => `"${text.replace(/["\\]/g, ' ')}"`;
/** MusicBrainz writes typographic quotes and hyphens, the shops' searches want the plain ones. */
const plain = (text: string) =>
  text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2010/g, '-');

/**
 * MusicBrainz shares one limit between everybody: about half the calls are refused for a second, however few we make.
 * Worth more tries than for a country, as the visitor is waiting for this.
 */
async function releaseGroups(query: string) {
  const answer = await get<{'release-groups'?: ReleaseGroup[]}>('release-group', {query, limit: '100'}, 10);
  if (!answer) throw new HttpError(503, 'MusicBrainz is busy, try again in a minute');
  return answer['release-groups'] ?? [];
}

/** The id of the artist of that name, the one who made `title` when several share the name (Air, Love, Harmonia). */
async function artistId(name: string, title: string) {
  const wanted = normalize(name);
  const byName = `artistname:${quoted(name)}`;
  const queries = [...(title ? [`${byName} AND releasegroup:${quoted(title)}`] : []), `${byName} AND ${STUDIO}`];
  for (const query of queries) {
    const counts = new Map<string, number>();
    for (const group of await releaseGroups(query)) {
      const exact = normalize(group.title) === normalize(title);
      for (const {name: credited, artist} of group['artist-credit'] ?? []) {
        if (normalize(artist.name) !== wanted && normalize(credited) !== wanted) continue;
        counts.set(artist.id, (counts.get(artist.id) ?? 0) + (exact ? 1000 : 1));
      }
    }
    const [best] = [...counts].sort((first, second) => second[1] - first[1]);
    if (best) return best[0];
  }
  return null;
}

/** Each album once: a "Bonus Tracks" edition of the same year has a page of its own there, and the same title here. */
export function eachOnce<Album extends Pick<ArtistAlbum, 'title' | 'year'>>(albums: Album[]) {
  const seen = new Set<string>();
  return albums.filter(({title, year}) => {
    const key = `${normalize(title)}|${year}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The artist's studio albums, the oldest first. `title` is one of them, to tell apart artists with the same name. */
export async function artistAlbums(name: string, title: string): Promise<ArtistAlbum[]> {
  const id = await artistId(name, title);
  if (!id) return [];
  const groups = (await releaseGroups(`arid:${id} AND ${STUDIO}`)).filter(group => group['first-release-date']);
  const titles = groups.map(group => normalize(group.title));
  return groups
    .sort((first, second) => first['first-release-date']!.localeCompare(second['first-release-date']!))
    .map(group => {
      const title = plain(tidy(group.title) || group.title);
      // Weezer named six albums "Weezer": the colour tells them apart.
      const shared = titles.filter(other => other === normalize(group.title)).length > 1;
      return {
        id: group.id,
        artist: plain((group['artist-credit'] ?? []).map(credit => credit.name + (credit.joinphrase ?? '')).join('')),
        title: shared && group.disambiguation ? `${title} (${plain(group.disambiguation)})` : title,
        year: Number(group['first-release-date']!.slice(0, 4)) || null,
      };
    });
}
