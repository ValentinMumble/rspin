import {useEffect, useMemo, useState} from 'react';
import {searchAlbums, type SearchResult} from '../api';
import {messageOf} from '../errors';
import {normalize, tidy} from '../likes';
import {sharpCover} from '../sizes';
import type {Album, Wish} from '../types';
import {useInSteps} from '../useInSteps';
import {albumWish, wishKey, wishOf} from '../wishes';
import {Bookmark} from './Bookmark';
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
  onOpen,
  onConnect,
}: WishlistViewProps & WithSize & {typing: boolean}) {
  const [find, setFind] = useState('');
  const [found, setFound] = useState<{query: string; results: SearchResult[]; error: string | null} | null>(null);
  const query = find.trim();
  const needle = normalize(find);
  const asked = query.length >= 2;
  const answer = asked && found?.query === query ? found : null;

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

  const drawn = useInSteps(records);

  const known = new Set(records.map(album => wishKey(album.artist, album.title)));
  const elsewhere = [...(answer?.results ?? [])]
    .sort((first, second) => Number(first.type === 'single') - Number(second.type === 'single'))
    .map(({artist, title, year, cover}) => wishOf({artist, title: tidy(title) || title, year, cover}))
    .filter((wish, index, list) => !known.has(wish.key) && list.findIndex(item => item.key === wish.key) === index);

  const tile = (wish: Wish, album?: Album) => {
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
            Tap <Bookmark /> Vinyl or <Bookmark /> CD under the records you want.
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
      {asked && records.length > 0 && <p className="explore-label">On the timeline</p>}
      <ul className="pick-grid">{drawn.map(album => tile(albumWish(album), album))}</ul>
      {asked && (
        <>
          {(!answer || elsewhere.length > 0) && <p className="explore-label">Elsewhere on Spotify</p>}
          <p className="field-hint" aria-live="polite">
            {answer
              ? (answer.error ?? (records.length + elsewhere.length === 0 ? `No record found for "${query}".` : ''))
              : 'Searching…'}
          </p>
          <ul className="pick-grid">{elsewhere.map(wish => tile(wish))}</ul>
        </>
      )}
    </div>
  );
}
