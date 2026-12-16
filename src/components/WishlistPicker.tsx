import {useMemo, useState} from 'react';
import {searchAlbums, type SearchResult} from '../api';
import {messageOf} from '../errors';
import {normalize, tidy} from '../likes';
import {mediumNames} from '../owned';
import {sharpCover} from '../sizes';
import type {Album, Wish} from '../types';
import {useInSteps} from '../useInSteps';
import {albumWish, wishKey, wishOf} from '../wishes';
import {Cover} from './Cover';
import {MarkedCover} from './Marks';
import type {WishlistViewProps, WithSize} from './WishlistView';

/** Records to tick: the ones you like on Spotify first, or any by name, on the timeline or not. */
export function WishlistPicker({
  allAlbums,
  likes,
  wishlist,
  collection,
  format,
  large,
  onConnect,
}: WishlistViewProps & WithSize) {
  const medium = format === 'any' ? undefined : format;
  const want = `Tap the records you want${medium ? ` on ${mediumNames([medium])}` : ''}.`;
  const [find, setFind] = useState('');
  const [found, setFound] = useState<{query: string; results: SearchResult[]; error: string | null} | null>(null);
  const [searching, setSearching] = useState(false);
  const needle = normalize(find);

  const records = useMemo(() => {
    const songs = (album: Album) => likes?.get(album.id)?.songs.length ?? 0;
    const artist = (album: Album) => likes?.get(album.id)?.artistLikes ?? 0;
    const listed = needle
      ? allAlbums.filter(album => normalize(`${album.artist} ${album.title}`).includes(needle))
      : allAlbums;
    return [...listed].sort((first, second) => songs(second) - songs(first) || artist(second) - artist(first));
  }, [allAlbums, likes, needle]);

  const drawn = useInSteps(records);

  const known = new Set(records.map(album => wishKey(album.artist, album.title)));
  const elsewhere = (found?.query === needle ? found.results : [])
    .map(({artist, title, year, cover}) => wishOf({artist, title: tidy(title) || title, year, cover}))
    .filter((wish, index, list) => !known.has(wish.key) && list.findIndex(item => item.key === wish.key) === index);

  const search = async () => {
    if (!needle || searching) return;
    setSearching(true);
    try {
      setFound({query: needle, results: await searchAlbums(find.trim()), error: null});
    } catch (problem) {
      setFound({query: needle, results: [], error: messageOf(problem)});
    } finally {
      setSearching(false);
    }
  };

  const tile = (wish: Wish, album?: Album) => {
    const songs = (album && likes?.get(album.id)?.songs.length) ?? 0;
    const on = medium ? wishlist.mediumsOf(wish.key).includes(medium) : wishlist.has(wish.key);
    const owned = collection.ownedOn(wish.artist, wish.title);
    return (
      <li key={wish.key}>
        <button
          type="button"
          className="pick"
          aria-pressed={on}
          aria-label={`${wish.title} by ${wish.artist}${owned ? `, you own it on ${owned}` : ''}`}
          onClick={() => wishlist.toggle(wish, medium)}
        >
          <MarkedCover owned={collection.mediumsOf(wish.artist, wish.title)}>
            <Cover src={large ? sharpCover(wish.cover, album) : wish.cover} title={wish.title} />
          </MarkedCover>
          <span className="pick-mark" aria-hidden="true">
            {on ? '★' : '☆'}
          </span>
          {songs > 0 && (
            <span className="genre-album-heart" title={`${songs} of your liked songs`}>
              ♥<b>{songs}</b>
            </span>
          )}
          <span className="genre-album-title">{wish.title}</span>
          <span className="genre-album-meta">{[wish.artist, wish.year].filter(Boolean).join(' · ')}</span>
        </button>
      </li>
    );
  };

  return (
    <div className="picker">
      <form
        className="picker-find"
        onSubmit={event => {
          event.preventDefault();
          void search();
        }}
      >
        <input
          className="search"
          type="search"
          placeholder="Find any record"
          aria-label="Find any record"
          value={find}
          onChange={event => setFind(event.target.value)}
        />
        {needle && (
          <button type="submit" className="toggle" disabled={searching}>
            {searching ? 'Searching…' : 'Search all of Spotify'}
          </button>
        )}
        <p className="field-hint">
          {likes ? (
            `${want} The ones with the most songs you like come first.`
          ) : onConnect ? (
            <>
              {want}{' '}
              <button type="button" className="link" onClick={onConnect}>
                Connect Spotify
              </button>{' '}
              to see the ones you like first.
            </>
          ) : (
            want
          )}
        </p>
      </form>
      {elsewhere.length > 0 && <p className="explore-label">On the timeline</p>}
      {records.length === 0 && <p className="field-hint">No record on the timeline matches.</p>}
      <ul className="pick-grid">{drawn.map(album => tile(albumWish(album), album))}</ul>
      {found?.query === needle && found.error && <p className="field-hint">{found.error}</p>}
      {elsewhere.length > 0 && (
        <>
          <p className="explore-label">Elsewhere on Spotify</p>
          <ul className="pick-grid">{elsewhere.map(wish => tile(wish))}</ul>
        </>
      )}
    </div>
  );
}
