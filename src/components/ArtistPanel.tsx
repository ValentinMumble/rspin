import {useEffect, useMemo, useState} from 'react';
import {fetchArtist} from '../api';
import {normalize, type LikesByAlbum} from '../likes';
import {mediumNames} from '../owned';
import {albumsByArtist, artistKeys} from '../similar';
import type {Album, ArtistRecord, Medium} from '../types';
import {wishOf, type Wishlist} from '../wishlist';
import {MarkedCover} from './Marks';

/** Opens the artist's albums, `title` being one of them. */
export type OpenArtist = (name: string, title: string) => void;

interface ArtistPanelProps {
  name: string;
  /** The album it was opened from: tells apart artists with the same name. */
  title: string;
  allAlbums: Album[];
  likes: LikesByAlbum | null;
  wishlist: Wishlist;
  mediumsOf: (artist: string, title: string) => Medium[];
  /** The site owner adds albums to the timeline; visitors suggest them. */
  owner: boolean;
  onOpen: (id: string) => void;
  onSuggest: (query: string) => void;
}

// Answers stay for the visit, so coming back to an artist shows their albums at once.
const cache = new Map<string, ArtistRecord[]>();

interface Entry extends ArtistRecord {
  /** The album on the timeline, or null when it is not there yet. */
  album: Album | null;
}

/** The artist's studio albums, with the ones on the timeline (some are live records or best-ofs) in their place. */
function discography(records: ArtistRecord[], known: Album[]): Entry[] {
  const left = new Set(known);
  const entries = records.map((record): Entry => {
    const title = normalize(record.title);
    const album = [...left].find(item => {
      const other = normalize(item.title);
      // "Weezer" and "Weezer (Blue Album)" are one album when the year is the same.
      return other === title || (item.year === record.year && (other.startsWith(title) || title.startsWith(other)));
    });
    if (!album) return {...record, album: null};
    left.delete(album);
    return entryOf(album);
  });
  return [...entries, ...[...left].map(entryOf)].sort((first, second) => (first.year ?? 0) - (second.year ?? 0));
}

const entryOf = (album: Album): Entry => ({
  id: album.id,
  artist: album.artist,
  title: album.title,
  year: album.year,
  cover: album.spotify?.coverSmall ?? null,
  album,
});

export function ArtistPanel({
  name,
  title,
  allAlbums,
  likes,
  wishlist,
  mediumsOf,
  owner,
  onOpen,
  onSuggest,
}: ArtistPanelProps) {
  const cacheKey = `${name}|${title}`;
  const [records, setRecords] = useState<ArtistRecord[] | null>(() => cache.get(cacheKey) ?? null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(1);

  useEffect(() => {
    if (cache.has(cacheKey)) return;
    let cancelled = false;
    const load = async () => {
      try {
        const albums = await fetchArtist(name, title);
        cache.set(cacheKey, albums);
        if (!cancelled) setRecords(albums);
      } catch (problem) {
        if (!cancelled) setError(problem instanceof Error ? problem.message : String(problem));
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [cacheKey, name, title, attempt]);

  const entries = useMemo(() => {
    const index = albumsByArtist(allAlbums);
    const known = new Set([...artistKeys(name)].flatMap(key => index.get(key) ?? []));
    return discography(records ?? [], [...known]);
  }, [allAlbums, name, records]);

  const years = entries.flatMap(entry => entry.year ?? []);
  const owned = entries.filter(entry => mediumsOf(entry.artist, entry.title).length > 0).length;
  const liked = Math.max(0, ...entries.map(({album}) => (album && likes?.get(album.id)?.artistLikes) || 0));
  const missing = entries.some(entry => !entry.album);

  return (
    <div className="artist">
      <p className="kicker">Artist</p>
      <h2 id="panel-title">{name}</h2>
      {records && entries.length > 0 && (
        <p className="genre-facts">
          {entries.length} {entries.length === 1 ? 'album' : 'albums'}
          {years.length > 1 && `, ${Math.min(...years)} to ${Math.max(...years)}`}
          {owned > 0 && `, ${owned} in your collection`}.
          {liked > 0 && (
            <>
              {' '}
              <span className="heart-inline">♥</span> {liked} liked {liked === 1 ? 'song' : 'songs'}.
            </>
          )}
        </p>
      )}
      {!records && !error && <p className="field-hint">Finding their albums…</p>}
      {error && (
        <p className="field-hint">
          {error}.{' '}
          <button
            type="button"
            className="link"
            onClick={() => {
              setError(null);
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </button>
        </p>
      )}
      {records && entries.length === 0 && <p className="field-hint">No album found.</p>}
      {missing && (
        <p className="field-hint">
          The faded ones are not on the timeline yet: click one to {owner ? 'add' : 'suggest'} it. ☆ puts any of them on
          your wishlist.
        </p>
      )}
      <ul className="artist-albums">
        {entries.map(entry => {
          const wish = wishOf(entry);
          const wished = wishlist.has(wish.key);
          const mediums = mediumsOf(entry.artist, entry.title);
          const action = entry.album
            ? `Open ${entry.title}`
            : `${entry.title} is not on the timeline: ${owner ? 'add' : 'suggest'} it`;
          const songs = entry.album ? (likes?.get(entry.album.id)?.songs.length ?? 0) : 0;
          return (
            <li key={entry.id}>
              <button
                type="button"
                className={`wish-cover${entry.album ? '' : ' is-missing'}`}
                title={action}
                aria-label={mediums.length > 0 ? `${action}. You own it on ${mediumNames(mediums)}` : action}
                onClick={() => (entry.album ? onOpen(entry.album.id) : onSuggest(`${entry.artist} ${entry.title}`))}
              >
                <MarkedCover owned={mediums}>
                  <AlbumCover src={entry.cover} title={entry.title} />
                </MarkedCover>
              </button>
              <button
                type="button"
                className="artist-wish"
                aria-pressed={wished}
                aria-label={`${wished ? 'Take' : 'Put'} ${entry.title} ${wished ? 'off' : 'on'} your wishlist`}
                title={wished ? 'On your wishlist' : 'Add to wishlist'}
                onClick={() => wishlist.toggle(wish)}
              >
                {wished ? '★' : '☆'}
              </button>
              <span className="genre-album-title">{entry.title}</span>
              <span className="genre-album-meta">
                {entry.year}
                {songs > 0 && (
                  <span className="heart-inline" title={`${songs} of your liked songs`}>
                    {' '}
                    ♥{songs}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="explore-credit">
        Studio albums from{' '}
        <a href="https://musicbrainz.org" target="_blank" rel="noreferrer">
          MusicBrainz
        </a>
        , covers from Deezer
      </p>
    </div>
  );
}

/** The cover, or the title when there is none (the Cover Art Archive may not have it either). */
function AlbumCover({src, title}: {src: string | null; title: string}) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? (
    <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
  ) : (
    <span className="wish-blank" aria-hidden="true">
      {title}
    </span>
  );
}

/** The artist's name, which opens their albums. */
export function ArtistLink({artist, title, onArtist}: {artist: string; title: string; onArtist: OpenArtist}) {
  return (
    <button
      type="button"
      className="artist-link"
      title={`See every album by ${artist}`}
      onClick={() => onArtist(artist, title)}
    >
      {artist}
    </button>
  );
}
