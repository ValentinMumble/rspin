import {useEffect, useMemo, useState} from 'react';
import {searchAlbums, suggestAlbum, type SearchResult} from '../api';
import {messageOf} from '../errors';
import {normalize, tidy} from '../likes';
import {sharpCover} from '../sizes';
import type {Album, Wish} from '../types';
import {useInSteps} from '../useInSteps';
import {albumWish, finder, wishKey, wishOf} from '../wishes';
import type {Wishlist} from '../wishlist';
import {Cover} from './Cover';
import {MarkedCover} from './Marks';
import type {WishlistViewProps, WithSize} from './RecordsView';
import {WishButtons} from './WishButtons';

/** How long the typing stops before Spotify is asked. */
const PAUSE = 350;

/** A record on its way to the timeline, there, or refused. */
type Placed = {album?: Album; error?: string};
/** Records go there one after the other: MusicBrainz, asked for the country, takes one request a second. */
let queue = Promise.resolve();
function inLine(work: () => Promise<void>) {
  queue = queue.then(work);
}

/**
 * Records to star, on vinyl or on CD: the ones you like on Spotify first, or any by name. The timeline's show at once,
 * Spotify's a moment after. One of Spotify's that the owner stars also goes on the timeline.
 */
export function WishlistPicker({
  allAlbums,
  likes,
  wishlist,
  collection,
  large,
  typing,
  owner,
  onOpen,
  onPublished,
  onConnect,
}: WishlistViewProps & WithSize & {typing: boolean}) {
  const [find, setFind] = useState('');
  const [found, setFound] = useState<{query: string; results: SearchResult[]; error: string | null} | null>(null);
  /** What was put on the timeline from here, by wish key. */
  const [placed, setPlaced] = useState<ReadonlyMap<string, Placed>>(new Map());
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
    const here = new Set(results.map(({wish}) => placed.get(wish.key)?.album?.id));
    return records.filter(({id}) => !here.has(id));
  }, [records, results, placed]);
  const drawn = useInSteps(listed);

  const known = new Set(listed.map(album => wishKey(album.artist, album.title)));
  const elsewhere = results.filter(
    ({wish}, index) => !known.has(wish.key) && results.findIndex(item => item.wish.key === wish.key) === index,
  );

  const place = (key: string, {spotifyId, year}: SearchResult) => {
    const mark = (state: Placed) => setPlaced(current => new Map(current).set(key, state));
    mark({});
    inLine(async () => {
      try {
        const {album} = await suggestAlbum({spotifyId, note: '', year});
        mark({album});
        onPublished(album);
      } catch (problem) {
        mark({error: messageOf(problem)});
      }
    });
  };
  /** For the records found on Spotify: some are on the timeline already, as another edition. */
  const placing: Wishlist = {
    ...wishlist,
    toggle: (wish, medium) => {
      const adds = !medium || !wishlist.mediumsOf(wish.key).includes(medium);
      wishlist.toggle(wish, medium);
      const state = placed.get(wish.key);
      const found = results.find(item => item.wish.key === wish.key)?.result;
      if (!owner || !adds || !found || found.status === 'published' || (state && !state.error)) return;
      if (!finder(allAlbums, album => wishKey(album.artist, album.title))(wish.key)) place(wish.key, found);
    },
  };

  const tile = (wish: Wish, album: Album | undefined, list: Wishlist, state?: Placed) => {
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
        <WishButtons wishlist={list} wish={wish} small />
        {state && (
          <span className="genre-album-meta" role="status">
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
      <ul className="pick-grid">{drawn.map(album => tile(albumWish(album), album, wishlist))}</ul>
      {asked && (
        <>
          {(!answer || elsewhere.length > 0) && <p className="explore-label">Elsewhere on Spotify</p>}
          <p className="field-hint" aria-live="polite">
            {answer
              ? (answer.error ?? (listed.length + elsewhere.length === 0 ? `No record found for "${query}".` : ''))
              : 'Searching…'}
          </p>
          <ul className="pick-grid">
            {elsewhere.map(({wish}) => tile(wish, placed.get(wish.key)?.album, placing, placed.get(wish.key)))}
          </ul>
        </>
      )}
    </div>
  );
}
