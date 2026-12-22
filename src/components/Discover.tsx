import {useCallback, useEffect, useMemo, useState, type ReactNode} from 'react';
import {fetchArtist} from '../api';
import {useBackdrop} from '../backdrop';
import {normalize} from '../likes';
import {becauseOf, useSuggestions} from '../similar';
import {oneOf, useStored} from '../stored';
import type {ArtistRecord, Wish} from '../types';
import {finderOf, wishKey, wishOf} from '../wishes';
import type {Wishlist} from '../wishlist';
import {ArtistLink} from './ArtistPanel';
import {Cover} from './Cover';
import {MarkedCover} from './Marks';
import type {WithRecords} from './RecordsView';
import {WishButtons} from './WishButtons';
import {WishlistSimilar} from './WishlistSimilar';

const SIZES = {known: 18, missing: 12};
const DISPLAYS = [
  {key: 'covers', label: 'Covers'},
  {key: 'map', label: 'Map'},
] as const;
type Display = (typeof DISPLAYS)[number]['key'];

/** Records to get: the ones that go with your hunt, then what you miss by the artists you have most of. */
export function Discover(props: WithRecords) {
  const {allAlbums, wishlist, collection} = props;
  const [display, setDisplay] = useStored<Display>('retrospin.discover-display', oneOf(['covers', 'map'], 'covers'));
  /** Starred on this page: they start suggestions at the next visit, so nothing moves under the finger now. */
  const [starred, setStarred] = useState<Wish[]>([]);
  const seeds = useMemo(() => {
    const isNew = finderOf(starred);
    return wishlist.wishes.filter(wish => !isNew(wish.key));
  }, [wishlist.wishes, starred]);
  const here: Wishlist = {
    ...wishlist,
    toggle: (wish, medium) => {
      if (!wishlist.has(wish.key)) setStarred(current => [...current, wish]);
      wishlist.toggle(wish, medium);
    },
  };
  const {ownedOn} = collection;
  const owns = useCallback((artist: string, title: string) => ownedOn(artist, title) !== null, [ownedOn]);
  const {suggestions, searching, error} = useSuggestions(seeds, allAlbums, SIZES, owns);
  const rows = useMemo(() => becauseOf(suggestions ?? []), [suggestions]);
  const titleOf = new Map(seeds.map(seed => [seed.key, seed.title]));
  useBackdrop(rows[0]?.records[0]?.cover);

  return (
    <>
      <header className="wishlist-head">
        <h2>Discover</h2>
        <p>
          <span className="head-count">Records to get next. Tap ☆ to put one in your hunt</span>
          {wishlist.error && <span className="notice"> {wishlist.error.text}</span>}
        </p>
        {seeds.length > 0 && (
          <div className="head-controls">
            <div className="view-switch" role="group" aria-label="Show the suggestions as">
              {DISPLAYS.map(({key, label}) => (
                <button key={key} type="button" aria-pressed={display === key} onClick={() => setDisplay(key)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>
      <div className="discover">
        {seeds.length === 0 && (
          <p className="field-hint">Star a record in Hunt, and records that go with it show up here.</p>
        )}
        {seeds.length > 0 && display === 'map' && (
          <section className="discover-map" aria-label="Around your hunt">
            <WishlistSimilar
              {...props}
              wishlist={here}
              wishes={seeds}
              suggestions={suggestions}
              searching={searching}
              error={error}
            />
          </section>
        )}
        {seeds.length > 0 && display === 'covers' && (
          <>
            {rows.map(({because, records}) => (
              <CoverRow
                key={because ?? 'others'}
                title={
                  because ? (
                    <>
                      Because you want <b>{titleOf.get(because)}</b>
                    </>
                  ) : (
                    'More that goes with your hunt'
                  )
                }
              >
                {records.map(record => (
                  <Tile key={record.key} {...props} wishlist={here} record={record} />
                ))}
              </CoverRow>
            ))}
            {error ? (
              <p className="field-hint">No suggestions: {error}</p>
            ) : suggestions === null || searching ? (
              <p className="field-hint">
                {rows.length ? 'Looking for more…' : 'Looking for records that go with your hunt…'}
              </p>
            ) : (
              rows.length === 0 && <p className="field-hint">Nothing found that goes with your hunt yet.</p>
            )}
          </>
        )}
        {/* After the suggestions, or these would push them down. */}
        {(suggestions !== null || error) && <Sets {...props} wishlist={here} seeds={seeds} />}
      </div>
    </>
  );
}

/** A line of covers that slides sideways, under what they are there for. */
function CoverRow({title, note, children}: {title: ReactNode; note?: string; children: ReactNode}) {
  return (
    <section className="cover-row">
      <h3>{title}</h3>
      {note && <p className="field-hint">{note}</p>}
      <ul>{children}</ul>
    </section>
  );
}

/** A record with its stars, or the discs it is owned on. */
function Tile({
  record,
  byKey,
  collection,
  wishlist,
  owner,
  onOpen,
  onArtist,
  onSuggest,
}: WithRecords & {record: {artist: string; title: string; year: number | null; cover: string | null}}) {
  const {artist, title, year, cover} = record;
  const album = byKey.get(wishKey(artist, title));
  const owned = collection.mediumsOf(artist, title);
  const action = album ? `Open ${title}` : `${title} is not on the timeline: ${owner ? 'add' : 'suggest'} it`;
  return (
    <li>
      <button
        type="button"
        className="wish-cover"
        title={action}
        aria-label={action}
        onClick={() => (album ? onOpen(album.id) : onSuggest(`${artist} ${title}`))}
      >
        <MarkedCover owned={owned}>
          <Cover src={cover} title={title} />
        </MarkedCover>
      </button>
      <span className={`genre-album-title${album ? '' : ' is-elsewhere'}`}>{title}</span>
      <span className="genre-album-meta">
        <ArtistLink artist={artist} title={title} onArtist={onArtist} />
        {year && ` · ${year}`}
      </span>
      {owned.length > 0 ? (
        <span className="cover-owned">On your shelf</span>
      ) : (
        <WishButtons wishlist={wishlist} wish={wishOf(record)} small />
      )}
    </li>
  );
}

/** Sets shown, and artists looked at to find them: some are complete already. */
const MOST_SETS = 4;
const MOST_ARTISTS = 8;
/** Compilations have no set to complete. */
const NOBODY = new Set(['various', 'various artists', 'unknown artist']);
const discographies = new Map<string, ArtistRecord[] | null>();

/** The artists you have or want two records of or more, with the studio albums you do not own first. */
function Sets(props: WithRecords & {seeds: Wish[]}) {
  const {collection, wishlist, seeds} = props;
  const {ownedOn} = collection;
  const artists = useMemo(() => {
    const count = new Map<string, {artist: string; title: string; records: number}>();
    for (const {artist, title} of [...(collection.records ?? []), ...seeds]) {
      const key = normalize(artist);
      const known = count.get(key);
      count.set(key, {artist, title, records: (known?.records ?? 0) + 1});
    }
    return [...count.values()]
      .filter(({artist, records}) => records >= 2 && !NOBODY.has(normalize(artist)))
      .sort((first, second) => second.records - first.records)
      .slice(0, MOST_ARTISTS);
  }, [collection.records, seeds]);
  /** Goes up as albums come in: they are kept outside, for the whole visit. */
  const [, setLoaded] = useState(0);
  const [reading, setReading] = useState(true);

  const missingOf = useCallback(
    (artist: string) =>
      (discographies.get(artist) ?? []).filter(record => ownedOn(record.artist, record.title) === null),
    [ownedOn],
  );

  useEffect(() => {
    let wanted = true;
    const load = async () => {
      setReading(true);
      let sets = 0;
      // One after the other: MusicBrainz takes one request a second.
      for (const {artist, title} of artists) {
        if (!wanted || sets === MOST_SETS) break;
        if (!discographies.has(artist)) {
          try {
            discographies.set(artist, await fetchArtist(artist, title));
          } catch {
            discographies.set(artist, null);
          }
          if (wanted) setLoaded(count => count + 1);
        }
        if (missingOf(artist).length > 0) sets += 1;
      }
      if (wanted) setReading(false);
    };
    void load();
    return () => {
      wanted = false;
    };
  }, [artists, missingOf]);

  const sets = artists.filter(({artist}) => missingOf(artist).length > 0).slice(0, MOST_SETS);
  return (
    <>
      {sets.map(({artist}) => {
        const albums = discographies.get(artist) ?? [];
        const missing = missingOf(artist);
        const wanted = missing.filter(record => wishlist.has(wishKey(record.artist, record.title))).length;
        return (
          <CoverRow
            key={artist}
            title={
              <>
                Complete <b>{artist}</b>
              </>
            }
            note={`${albums.length - missing.length} of ${albums.length} albums on your shelf${wanted ? `, ${wanted} in your hunt` : ''}`}
          >
            {[...missing, ...albums.filter(record => !missing.includes(record))].map(record => (
              <Tile key={record.id} {...props} record={record} />
            ))}
          </CoverRow>
        );
      })}
      {reading && artists.length > 0 && <p className="field-hint">Reading the albums of artists you have most of…</p>}
    </>
  );
}
