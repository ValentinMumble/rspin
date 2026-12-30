import {useCallback, useEffect, useMemo, useState, type ReactNode} from 'react';
import {fetchArtist} from '../api';
import {useBackdrop} from '../backdrop';
import {lastAnswers} from '../cache';
import {useRatings} from '../community';
import {useKeptCovers} from '../kept-covers';
import {normalize} from '../likes';
import {becauseOf, bestRated, ROW_ORDERS, sortRow, useSuggestions, type RowOrder} from '../similar';
import {isLoved} from '../owned';
import {oneOf, useStored} from '../stored';
import type {ArtistRecord, Ratings, Wish} from '../types';
import {albumWish, finderOf, wishKey, wishOf} from '../wishes';
import type {Wishlist} from '../wishlist';
import {ArtistLink} from './ArtistPanel';
import {CommunityRating, RatingMark} from './CommunityRating';
import {Cover} from './Cover';
import {MarkedCover} from './Marks';
import {OrderMenu} from './OrderMenu';
import type {WithRecords} from './RecordsView';
import {WishButtons} from './WishButtons';
import {WishlistPicker} from './WishlistPicker';
import {WishlistSimilar, type MapRecord} from './WishlistSimilar';

const SIZES = {known: 28, missing: 20};
/** The same, around one record. */
const AROUND_ONE = {known: 20, missing: 16};
const DISPLAYS = [
  {key: 'covers', label: 'Covers'},
  {key: 'map', label: 'Map'},
] as const;
type Display = (typeof DISPLAYS)[number]['key'];
const ORDER_KEYS = Object.keys(ROW_ORDERS) as RowOrder[];

/** Rows under a record you love, and the records on the timeline one needs. */
const MOST_ROWS = 8;
const LEAST_IN_ROW = 2;
const MOST_RATED = 20;

/**
 * Records to get: the ones that go with the records you love, then what you miss by the artists you love most. Or the
 * ones that go with any record, found by name.
 */
export function Discover(props: WithRecords) {
  const {allAlbums, wishlist, collection} = props;
  const [display, setDisplay] = useStored<Display>('retrospin.discover-display', oneOf(['covers', 'map'], 'covers'));
  const [order, setOrder] = useStored<RowOrder>('retrospin.discover-order', oneOf(ORDER_KEYS, 'suggested'));
  /** Added on this page: they start suggestions at the next visit, so nothing moves under the finger now. */
  const [added, setAdded] = useState<Wish[]>([]);
  const wanted = useMemo(() => {
    const isNew = finderOf(added);
    return wishlist.wishes.filter(wish => !isNew(wish.key));
  }, [wishlist.wishes, added]);
  const {records: shelf, ownedOn} = collection;
  /** The records loved when the page opened: stars given or taken here count at the next visit, for the same reason. */
  const [lovedBefore] = useState(
    () => new Set([...(shelf ?? []), ...wishlist.wishes].filter(isLoved).map(({key}) => key)),
  );
  const loved = useMemo(() => {
    const counts = (record: {key: string; rating?: number}) =>
      lovedBefore.size > 0 ? lovedBefore.has(record.key) : isLoved(record);
    const owned = (shelf ?? []).filter(counts);
    const isOwned = finderOf(owned);
    return [...owned, ...wanted.filter(wish => counts(wish) && !isOwned(wish.key))];
  }, [wanted, shelf, lovedBefore]);
  /** With no stars given, the hunt says what you like. */
  const hearts = loved.length > 0 ? loved : wanted;
  /** The only record the page is about, when one was asked for. */
  const [around, setAround] = useState<MapRecord | null>(null);
  const seeds = useMemo<MapRecord[]>(() => (around ? [around] : hearts), [around, hearts]);
  const here: Wishlist = {
    ...wishlist,
    toggle: (wish, medium) => {
      if (!wishlist.has(wish.key)) setAdded(current => [...current, wish]);
      wishlist.toggle(wish, medium);
    },
  };
  const isHere = useMemo(() => {
    const isWanted = finderOf(wanted);
    return (artist: string, title: string) =>
      ownedOn(artist, title) !== null || Boolean(isWanted(wishKey(artist, title)));
  }, [wanted, ownedOn]);
  const {suggestions, similar, searching, error} = useSuggestions(
    seeds,
    allAlbums,
    around ? AROUND_ONE : SIZES,
    isHere,
  );
  const ratings = useRatings();
  const best = useMemo(() => {
    if (!similar || !ratings) return [];
    const skip = (artist: string, title: string) => isHere(artist, title) || wishKey(artist, title) === around?.key;
    return bestRated(seeds, similar, allAlbums, ratings, skip, MOST_RATED).map(albumWish);
  }, [seeds, similar, allAlbums, ratings, isHere, around]);
  /** Not before the ratings: their row comes first. */
  const rows = useMemo(() => {
    const isBest = finderOf(best);
    const others = ratings ? (suggestions ?? []).filter(({key}) => !isBest(key)) : [];
    if (around) return others.length > 0 ? [{because: around.key, records: others}] : [];
    return becauseOf(others, MOST_ROWS, LEAST_IN_ROW);
  }, [suggestions, best, ratings, around]);
  const titleOf = new Map(seeds.map(record => [record.key, record.title]));
  const hasSeeds = seeds.length > 0;
  const start = around ? around.title : 'your records';
  useBackdrop(around ? around.cover : rows[0]?.records[0]?.cover);
  useKeptCovers(
    'discover',
    around || searching || error || !suggestions ? null : [...best, ...suggestions].map(({cover}) => cover),
  );

  return (
    <>
      <header className="wishlist-head">
        <h2>Discover</h2>
        <p>
          <span className="head-count">
            {loved.length > 0 ? 'Records to get next, from the ones you gave 4 or 5 stars' : 'Records to get next'}. Tap
            Vinyl or CD to put one in your hunt
          </span>
          {wishlist.error && <span className="notice"> {wishlist.error.text}</span>}
        </p>
        {hasSeeds && (
          <div className="head-controls">
            {display === 'covers' && (
              <OrderMenu order={order} orders={ORDER_KEYS} labels={ROW_ORDERS} onOrder={setOrder} />
            )}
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
      <WishlistPicker {...props} wishlist={here} typing={false} onPick={setAround}>
        <div className="discover">
          {!hasSeeds && (
            <p className="field-hint">
              {shelf ? 'Give a record 4 or 5 stars, or find one above' : 'Find a record above'}, and records that go
              with it show up here.
            </p>
          )}
          {hasSeeds && display === 'map' && (
            <section className="discover-map" aria-label="Around your records">
              <WishlistSimilar
                {...props}
                wishlist={here}
                seeds={seeds}
                suggestions={suggestions}
                searching={searching}
                error={error}
                around={around}
                onAround={setAround}
              />
            </section>
          )}
          {hasSeeds && display === 'covers' && (
            <>
              {around && (
                <Around
                  {...props}
                  wishlist={here}
                  record={around}
                  hasOthers={hearts.length > 0}
                  onBack={() => setAround(null)}
                />
              )}
              {best.length > 0 && (
                <CoverRow title={<>Best rated that go with {around ? <b>{around.title}</b> : 'your records'}</>}>
                  {sortRow(best, order, ratings).map(record => (
                    <Tile key={record.key} {...props} wishlist={here} record={record} ratings={ratings} />
                  ))}
                </CoverRow>
              )}
              {rows.map(({because, records}) => (
                <CoverRow
                  key={because ?? 'others'}
                  title={
                    around ? (
                      <>
                        More that goes with <b>{around.title}</b>
                      </>
                    ) : because ? (
                      <>
                        Because you {loved.length > 0 ? 'love' : 'want'} <b>{titleOf.get(because)}</b>
                      </>
                    ) : (
                      'More that goes with your records'
                    )
                  }
                >
                  {sortRow(records, order, ratings).map(record => (
                    <Tile key={record.key} {...props} wishlist={here} record={record} ratings={ratings} />
                  ))}
                </CoverRow>
              ))}
              {error ? (
                <p className="field-hint">No suggestions: {error}</p>
              ) : suggestions === null || searching ? (
                <p className="field-hint">
                  {rows.length
                    ? 'Looking for more…'
                    : `Looking for records that go with ${around ? around.title : 'yours'}…`}
                </p>
              ) : (
                rows.length + best.length === 0 && (
                  <p className="field-hint">Nothing found that goes with {start} yet.</p>
                )
              )}
            </>
          )}
          {/* After the suggestions, or these would push them down. */}
          {!around && (suggestions !== null || error) && (
            <Sets {...props} wishlist={here} wanted={wanted} loved={loved} ratings={ratings} order={order} />
          )}
        </div>
      </WishlistPicker>
    </>
  );
}

/** The record that was looked for, over the ones that go with it. */
function Around({
  record,
  hasOthers,
  onBack,
  byKey,
  collection,
  wishlist,
  owner,
  onOpen,
  onArtist,
  onSuggest,
}: WithRecords & {record: MapRecord; hasOthers: boolean; onBack: () => void}) {
  const {key, artist, title, year, cover} = record;
  const album = byKey.get(key);
  const open = () => (album ? onOpen(album.id) : onSuggest(`${artist} ${title}`));
  const action = album ? 'Open' : owner ? 'Add to timeline' : 'Suggest';
  const owned = collection.mediumsOf(artist, title);
  return (
    <section className="around" aria-label={title}>
      <button type="button" className="toggle" onClick={onBack}>
        ‹ {hasOthers ? 'All your records' : 'Back'}
      </button>
      <button type="button" className="wish-cover" title={`${action}: ${title}`} onClick={open}>
        <MarkedCover owned={owned}>
          <Cover src={cover} title={title} />
        </MarkedCover>
      </button>
      <div>
        <b>{title}</b>
        <span className="genre-album-meta">
          <ArtistLink artist={artist} title={title} onArtist={onArtist} />
          {year && ` · ${year}`}
        </span>
        <span className="genre-album-meta">
          <CommunityRating artist={artist} title={title} />
        </span>
        <div className="around-actions">
          {owned.length > 0 ? (
            <span className="cover-owned">On your shelf</span>
          ) : (
            <WishButtons wishlist={wishlist} wish={wishOf(record)} small />
          )}
          <button type="button" className="toggle" onClick={open}>
            {action}
          </button>
        </div>
      </div>
    </section>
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

/** A record with the buttons to want it, or the discs it is owned on. */
function Tile({
  record,
  ratings,
  byKey,
  collection,
  wishlist,
  owner,
  onOpen,
  onArtist,
  onSuggest,
}: WithRecords & {
  record: {artist: string; title: string; year: number | null; cover: string | null};
  /** What Discogs' members give the records read so far. */
  ratings: Ratings | null;
}) {
  const {artist, title, year, cover} = record;
  const album = byKey.get(wishKey(artist, title));
  const rating = ratings?.[wishKey(artist, title)];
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
      <span className="genre-album-meta">
        {rating ? (
          <RatingMark rating={rating[0]} votes={rating[1]} />
        ) : ratings ? (
          <CommunityRating artist={artist} title={title} patient />
        ) : (
          // The line is there from the start, so the buttons under it do not move.
          '\u00a0'
        )}
      </span>
      {owned.length === 0 && <WishButtons wishlist={wishlist} wish={wishOf(record)} small />}
    </li>
  );
}

/** Sets shown, and artists looked at to find them: some are complete already. */
const MOST_SETS = 4;
const MOST_ARTISTS = 8;
/** Compilations have no set to complete. */
const NOBODY = new Set(['various', 'various artists', 'unknown artist']);
const kept = lastAnswers<ArtistRecord[] | null>('discographies');
const discographies = kept.answers;

/** The artists you have or want two records of or more, the most loved first, with the studio albums you miss first. */
function Sets(props: WithRecords & {wanted: Wish[]; loved: {key: string}[]; ratings: Ratings | null; order: RowOrder}) {
  const {collection, wishlist, wanted: hunt, loved, ratings, order} = props;
  const {ownedOn} = collection;
  const artists = useMemo(() => {
    const lovedKeys = new Set(loved.map(({key}) => key));
    const count = new Map<string, {artist: string; title: string; records: number; loved: number}>();
    for (const record of [...(collection.records ?? []), ...hunt]) {
      const {artist, title} = record;
      const key = normalize(artist);
      const known = count.get(key);
      count.set(key, {
        artist,
        title,
        records: (known?.records ?? 0) + 1,
        loved: (known?.loved ?? 0) + (lovedKeys.has(record.key) ? 1 : 0),
      });
    }
    return [...count.values()]
      .filter(({artist, records}) => records >= 2 && !NOBODY.has(normalize(artist)))
      .sort((first, second) => second.loved - first.loved || second.records - first.records)
      .slice(0, MOST_ARTISTS);
  }, [collection.records, hunt, loved]);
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
            void kept.save();
          } catch {
            discographies.set(artist, (await kept.last(artist)) ?? null);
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
  useKeptCovers(
    'sets',
    reading ? null : sets.flatMap(({artist}) => (discographies.get(artist) ?? []).map(({cover}) => cover)),
  );
  return (
    <>
      {sets.map(({artist}) => {
        const albums = discographies.get(artist) ?? [];
        const missing = missingOf(artist);
        const owned = albums.filter(record => !missing.includes(record));
        const wanted = missing.filter(record => wishlist.has(wishKey(record.artist, record.title))).length;
        return (
          <CoverRow
            key={artist}
            title={
              <>
                Complete <b>{artist}</b>
              </>
            }
            note={`${owned.length} of ${albums.length} albums on your shelf${wanted ? `, ${wanted} in your hunt` : ''}`}
          >
            {sortRow(missing, order, ratings).map(record => (
              <Tile key={record.id} {...props} record={record} ratings={ratings} />
            ))}
            {owned.length > 0 && <li className="row-split">On your shelf</li>}
            {sortRow(owned, order, ratings).map(record => (
              <Tile key={record.id} {...props} record={record} ratings={ratings} />
            ))}
          </CoverRow>
        );
      })}
      {reading && artists.length > 0 && <p className="field-hint">Reading the albums of artists you have most of…</p>}
    </>
  );
}
