import type {ArtistRecord} from '../src/types';
import {albumCovers, coverKey} from './_lib/deezer.js';
import {handle, HttpError, json, keptFor} from './_lib/http.js';
import {artistAlbums, eachOnce} from './_lib/musicbrainz.js';
import {normalize} from './_lib/names.js';
import {artistKey, redis} from './_lib/store.js';

const MONTH = 30 * 24 * 60 * 60;

async function albumsOf(artist: string, title: string): Promise<ArtistRecord[]> {
  const albums = await artistAlbums(artist, title);
  if (albums.length === 0) return [];
  const covers = await albumCovers(
    artist,
    albums.map(album => album.title),
  ).catch(() => new Map<string, string>());
  return albums.map(({id, ...album}) => ({
    id,
    ...album,
    // Not on Deezer: the Cover Art Archive may have it, under MusicBrainz's id.
    cover: covers.get(coverKey(album.title)) ?? `https://coverartarchive.org/release-group/${id}/front-250`,
  }));
}

/**
 * GET /api/artist?name=&title=: the artist's studio albums, from MusicBrainz, the oldest first. `title` is one of
 * their albums, to tell apart artists with the same name.
 */
export function GET(request: Request) {
  return handle(request, async () => {
    const params = new URL(request.url).searchParams;
    const name = (params.get('name') ?? '').trim();
    const title = (params.get('title') ?? '').trim();
    if (!name || name.length > 200 || title.length > 300) throw new HttpError(400, 'Give an artist name');
    const store = redis();
    const key = artistKey(`${normalize(name)}|${normalize(title)}`);
    let albums = await store.get<ArtistRecord[]>(key);
    if (!albums) {
      albums = await albumsOf(name, title);
      // "The Velvet Underground & Nico": the first name's albums.
      if (albums.length === 0 && name.includes(' & ')) albums = await albumsOf(name.split(' & ')[0], title);
      await store.set(key, albums, {ex: MONTH});
    }
    return json({albums: eachOnce(albums)}, keptFor(86400));
  });
}
