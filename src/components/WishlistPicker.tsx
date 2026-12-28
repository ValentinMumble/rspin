import {useEffect, useMemo, useState} from 'react';
import {searchAlbums, type SearchResult} from '../api';
import {messageOf} from '../errors';
import {normalize, tidy} from '../likes';
import {sharpCover} from '../sizes';
import type {Album, Wish} from '../types';
import type {Placed} from '../usePlacing';
import {useInSteps} from '../useInSteps';
import {albumWish, wishKey, wishOf} from '../wishes';
import {Cover} from './Cover';
import {MarkedCover} from './Marks';
import type {WishlistViewProps, WithSize} from './RecordsView';
import {WishButtons} from './WishButtons';

/** How long the typing stops before Spotify is asked. */
const PAUSE = 350;

/**
 * Records to star, on vinyl or on CD: the ones you like on Spotify first, or any by name. The timeline's show at once,
 * Spotify's a moment after.
 */
export function WishlistPicker({
  allAlbums,
  likes,
  wishlist,
  collection,
  large,
  typing,
  placedOf,
  onOpen,
  onConnect,
}: WishlistViewProps & WithSize & {typing: boolean}) {
  const [find, setFind] = useState('');
  const [found, setFound] = useState<{query: string; results: SearchResult[]; error: string | null} | null>(null);
  const query = find.trim();
  const needle = normalize(find);
  const asked = query.length >= 2;
  /** The last answer stays while the next one comes: the page would jump at each letter. */
  const answer = asked ? found : null;
  const searching = asked && found?.query !== query;

  useEffect(() => {
    if (!asked) return;
    let wanted = true;
    const timer = window.setTimeout(async () => {
      try {
        const results = await searchAlbums(query.slice(0, 100));
        if (wanted) setFound({query, results, error: null});
      } catch (problem) {
        if (wanted) setFound({query, results: [], error: messageOf(problem)});
      }
    }, PAUSE);
    return () => {
      wanted = false;
      window.clearTimeout(timer);
    };
  }, [asked, query]);

  const records = useMemo(() => {
    const songs = (album: Album) => likes?.get(album.id)?.songs.length ?? 0;
    const artist = (album: Album) => likes?.get(album.id)?.artistLikes ?? 0;
    // From the start of a word: "can" is not "American".
    const listed = needle
      ? allAlbums.filter(album => ` ${normalize(`${album.artist} ${album.title}`)}`.includes(` ${needle}`))
      : allAlbums;
    return [...listed].sort((first, second) => songs(second) - songs(first) || artist(second) - artist(first));
  }, [allAlbums, likes, needle]);

  const results = useMemo(
    () =>
      [...(answer?.results ?? [])]
        .sort((first, second) => Number(first.type === 'single') - Number(second.type === 'single'))
        .map(result => {
          const {artist, title, year, cover} = result;
          return {result, wish: wishOf({artist, title: tidy(title) || title, year, cover})};
        }),
    [answer],
  );
  // One just put on the timeline stays where it was tapped.
  const listed = useMemo(() => {
    const here = new Set(results.map(({wish}) => placedOf(wish.key)?.album?.id));
    return records.filter(({id}) => !here.has(id));
  }, [records, results, placedOf]);
  const drawn = useInSteps(listed);

  const known = new Set(listed.map(album => wishKey(album.artist, album.title)));
  const elsewhere = results.filter(
    ({wish}, index) => !known.has(wish.key) && results.findIndex(item => item.wish.key === wish.key) === index,
  );

  const tile = (wish: Wish, album: Album | undefined, state?: Placed) => {
    const songs = (album && likes?.get(album.id)?.songs.length) ?? 0;
    const cover = (
      <MarkedCover owned={collection.mediumsOf(wish.artist, wish.title)}>
        <Cover src={large ? sharpCover(wish.cover, album) : wish.cover} title={wish.title} />
      </MarkedCover>
    );
    return (
      <li key={wish.key}>
        {album ? (
          <button type="button" className="pick" title={`Open ${wish.title}`} onClick={() => onOpen(album.id)}>
            {cover}
          </button>
        ) : (
          <div className="pick">{cover}</div>
        )}
        {songs > 0 && (
          <span className="genre-album-heart" title={`${songs} of your liked songs`}>
            ♥<b>{songs}</b>
          </span>
        )}
        <span className="genre-album-title">{wish.title}</span>
        <span className="genre-album-meta">{[wish.artist, wish.year].filter(Boolean).join(' · ')}</span>
        <WishButtons wishlist={wishlist} wish={wish} small />
        {state && (
          <span className="pick-state" role="status">
            {state.error
              ? `Not on the timeline: ${state.error}`
              : state.album
                ? 'On the timeline'
                : 'Adding to the timeline…'}
          </span>
        )}
      </li>
    );
  };

  return (
    <div className="picker">
      <form
        className="picker-find"
        onSubmit={event => {
          event.preventDefault();
          // Puts a phone's keyboard away: the results are there already.
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        }}
      >
        <input
          className="search"
          type="search"
          placeholder="Find any record"
          aria-label="Find any record"
          autoFocus={typing}
          enterKeyHint="search"
          value={find}
          onChange={event => setFind(event.target.value)}
        />
        {!asked && (
          <p className="field-hint">
            Tap Vinyl or CD under the records you want.
            {likes
              ? ' The ones with the most songs you like come first.'
              : onConnect && (
                  <>
                    {' '}
                    <button type="button" className="link" onClick={onConnect}>
                      Connect Spotify
                    </button>{' '}
                    to see the ones you like first.
                  </>
                )}
          </p>
        )}
      </form>
      {asked && listed.length > 0 && <p className="explore-label">On the timeline</p>}
      <ul className="pick-grid">{drawn.map(album => tile(albumWish(album), album))}</ul>
      {asked && (
        <>
          <p className="explore-label" aria-live="polite">
            Elsewhere on Spotify
            {searching ? ': searching…' : elsewhere.length === 0 && !answer?.error && ': nothing more'}
          </p>
          {!searching && answer?.error && <p className="field-hint">{answer.error}</p>}
          <ul className="pick-grid">
            {elsewhere.map(({wish}) => tile(wish, placedOf(wish.key)?.album, placedOf(wish.key)))}
          </ul>
        </>
      )}
    </div>
  );
}
