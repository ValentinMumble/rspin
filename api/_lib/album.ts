import type {Album} from '../../src/types';
import {similarArtists} from './deezer.js';
import {HttpError} from './http.js';
import type {DiscogsRecord} from './discogs.js';
import {allAlbums, saveAlbum} from './lists.js';
import {artistCountry} from './musicbrainz.js';
import {normalize, slug, tidy} from './names.js';
import {detectScene, fetchTags, mergeTags} from './scene.js';
import {albumDetails, searchAlbums, type AlbumDetails} from './spotify.js';
import {ALBUMS, PENDING, redis, SIMILAR, SPOTIFY_IDS} from './store.js';

/** Builds a timeline album from a Spotify album: cover, links, songs, plus scene (Last.fm) and country (MusicBrainz). */
export async function buildAlbum(spotifyId: string, options: {note: string; year: number | null}): Promise<Album> {
  const details = await albumDetails(spotifyId);
  const title = tidy(details.name) || details.name;
  const artist = details.artists.join(' & ');
  const releaseYear = Number(details.release.slice(0, 4));
  const year = options.year ?? releaseYear;
  const [tags, country] = await Promise.all([
    fetchTags(details.artists[0], title),
    artistCountry(details.artistIds[0], details.artists[0], normalize),
  ]);
  return {
    id: slug(`${artist} ${title}`),
    year,
    date: year === releaseYear && details.precision === 'day' ? details.release : String(year),
    artist,
    title,
    scene: detectScene(tags, year),
    country,
    tags: mergeTags(tags),
    note: options.note,
    spotify: spotifyOf(details),
  };
}

const spotifyOf = ({id, url, name, cover, coverSmall, artistIds, tracks}: AlbumDetails): Album['spotify'] => ({
  ...{id, url, name, cover, coverSmall, artistIds, tracks},
});

/** Names compared letter by letter: "Tago-Mago" is "Tago Mago". One with no Latin letter stays as it is. */
const letters = (name: string) => normalize(name).replaceAll(' ', '') || name.toLowerCase();

/** The record on Spotify, when it has it: same title, and one artist in common. */
async function onSpotify({artist, artists, title}: DiscogsRecord): Promise<AlbumDetails | null> {
  const names = new Set([artist, ...artists, ...(artist === 'Various' ? ['Various Artists'] : [])].map(letters));
  const same = (await searchAlbums(`${artist} ${title}`.slice(0, 200))).filter(
    found =>
      letters(found.title) === letters(title) &&
      [found.artist, ...found.artist.split(', ')].some(name => names.has(letters(name))),
  );
  const best = same.find(({type}) => type === 'album') ?? same[0];
  return best ? albumDetails(best.spotifyId) : null;
}

/** Builds a timeline album from a Discogs record: its first year and its genres are there, the rest is on Spotify. */
export async function buildFromDiscogs(record: DiscogsRecord): Promise<Album> {
  const {artist, artists, title, tags} = record;
  const details = await onSpotify(record);
  const released = Number(details?.release.slice(0, 4)) || Infinity;
  const year = Math.min(record.year ?? Infinity, released);
  if (!Number.isFinite(year)) throw new HttpError(422, 'Discogs does not say when it came out');
  // The first of January is what Spotify says when it only knows the year.
  const exact = details && year === released && details.precision === 'day' && !details.release.endsWith('-01-01');
  return {
    id: slug(`${artist} ${title}`) || slug(record.key) || `record-${year}`,
    year,
    date: exact ? details.release : String(year),
    // As Discogs names it: that is how the collection and the wantlist find their album.
    artist,
    title,
    scene: detectScene({album: tags, artist: []}, year),
    country: artist === 'Various' ? null : await artistCountry(details?.artistIds[0] ?? null, artists[0], normalize),
    tags: tags.slice(0, 12).map(({name, weight}) => [name, weight]),
    note: '',
    spotify: details && spotifyOf(details),
  };
}

/** The album of the timeline that is this record, under its name or under Spotify's. */
export async function albumOf(key: string, spotifyId: string | null) {
  const albums = Object.values(await allAlbums());
  return (
    albums.find(({artist, title}) => `${normalize(artist)}|${normalize(title)}` === key) ??
    albums.find(({spotify}) => spotifyId !== null && spotify?.id === spotifyId)
  );
}

/** Puts an album on the timeline (and takes it out of the review queue). */
export async function publish(album: Album) {
  const store = redis();
  const taken = await store.hget<Album>(ALBUMS, album.id);
  // Same artist and title as another record (e.g. Weezer's several "Weezer"): keep both apart by year.
  const stored = taken && taken.spotify?.id !== album.spotify?.id ? {...album, id: `${album.id}-${album.year}`} : album;
  await saveAlbum(stored);
  if (stored.spotify) {
    await store.sadd(SPOTIFY_IDS, stored.spotify.id);
    await store.hdel(PENDING, stored.spotify.id);
  }
  await rememberSimilarArtists(stored.artist);
  return stored;
}

/** Stores the artist's similar artists once, so the new album gets its links in the galaxy. Best effort. */
async function rememberSimilarArtists(artist: string) {
  try {
    const store = redis();
    if (await store.hexists(SIMILAR, artist)) return;
    let artists = await similarArtists(artist);
    if (artists.length === 0 && artist.includes(' & ')) artists = await similarArtists(artist.split(' & ')[0]);
    await store.hset(SIMILAR, {[artist]: artists.slice(0, 100).map(item => [item.name, item.match])});
  } catch (error) {
    console.error('Could not store similar artists', artist, error);
  }
}
