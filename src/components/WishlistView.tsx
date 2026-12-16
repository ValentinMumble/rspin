import {useCallback, useMemo, useState} from 'react';
import {searchAlbums, type SearchResult} from '../api';
import {normalize, tidy, type LikesByAlbum} from '../likes';
import {mediumNames, type Collection} from '../owned';
import {WANTS_FROM_FRANCE, type Format} from '../shops';
import {useSuggestions, type Suggestion} from '../similar';
import {readStored, writeStored} from '../stored';
import type {Album, Wish} from '../types';
import {albumWish, initial, ORDERS, wishedOn, wishKey, wishOf, type Order, type Wishlist} from '../wishlist';
import {ArtistLink, type OpenArtist} from './ArtistPanel';
import {FormatSwitch} from './FormatSwitch';
import {MarkedCover} from './Marks';
import {ShopLinks} from './ShopLinks';
import {WishButtons} from './WishButtons';
import {WishlistMap} from './WishlistMap';

interface WishlistViewProps {
  allAlbums: Album[];
  likes: LikesByAlbum | null;
  wishlist: Wishlist;
  /** The owner's records, from Discogs. */
  collection: Collection;
  /** The site owner adds albums to the timeline; visitors suggest them. */
  owner: boolean;
  format: Format;
  onFormat: (format: Format) => void;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onArtist: OpenArtist;
  onSuggest: (query: string) => void;
  /** Connects Spotify, when the visitor has not. */
  onConnect: (() => void) | null;
}

type Tab = 'records' | 'similar' | 'pick' | 'owned';

const SIZES = {known: 18, missing: 12};

export function WishlistView(props: WishlistViewProps) {
  const {allAlbums, wishlist, collection, owner, format, onFormat} = props;
  const {wishes} = wishlist;
  /** It opens on Pick for a visitor with no record yet. Discogs' list comes a little later than the page. */
  const [hadRecords] = useState(wishes.length > 0);
  const [picked, setTab] = useState<Tab | null>(null);
  const tab = picked ?? (hadRecords || wishlist.onDiscogs ? 'records' : 'pick');
  const [order, setOrder] = useOrder('retrospin.wishlist-order', 'added');
  const [ownedOrder, setOwnedOrder] = useOrder('retrospin.owned-order', 'artist');
  /** Which records show. Apart from the format new ones are wished on. */
  const [wishedFormat, setWishedFormat] = useShown('retrospin.wished-format');
  const [ownedFormat, setOwnedFormat] = useShown('retrospin.owned-format');
  const shown = useMemo(
    () =>
      wishes
        .filter(wish => wishedFormat === 'any' || wishedOn(wish).includes(wishedFormat))
        .sort(ORDERS[order].compare),
    [wishes, wishedFormat, order],
  );
  const years = wishes.flatMap(wish => wish.year ?? []);
  const byKey = useMemo(
    () => new Map(allAlbums.map(album => [wishKey(album.artist, album.title), album] as const)),
    [allAlbums],
  );
  const tabs: [Tab, string][] = [
    ['records', 'Records'],
    ['similar', 'Similar'],
    ['pick', 'Pick'],
    ...(owner || collection.records ? ([['owned', 'Owned']] as [Tab, string][]) : []),
  ];

  return (
    <section className="wishlist" aria-labelledby="wishlist-title">
      <header className="wishlist-head">
        <h2 id="wishlist-title">Wishlist</h2>
        <p>
          {wishes.length === 0
            ? 'No record yet'
            : `${wishes.length} ${wishes.length === 1 ? 'record' : 'records'}${
                years.length > 1 ? `, ${Math.min(...years)} to ${Math.max(...years)}` : ''
              }`}
          {wishlist.onDiscogs && wishes.length > 0 && (
            <>
              {' · '}
              <a
                href={WANTS_FROM_FRANCE}
                target="_blank"
                rel="noreferrer"
                title="Your Discogs wantlist: every copy for sale in France"
              >
                For sale from France
              </a>
            </>
          )}
          {wishlist.error && <span className="notice"> {wishlist.error.text}</span>}
        </p>
        <div className="view-switch wishlist-tabs" role="group" aria-label="Wishlist view">
          {tabs.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'records' && wishes.length > 1 && <OrderMenu order={order} onOrder={setOrder} />}
        {tab === 'owned' && collection.records && <OrderMenu order={ownedOrder} onOrder={setOwnedOrder} />}
        {tab === 'records' && wishes.length > 0 && (
          <FormatSwitch label="Show" format={wishedFormat} onFormat={setWishedFormat} />
        )}
        {tab === 'similar' && <FormatSwitch format={format} onFormat={onFormat} />}
        {tab === 'pick' && <FormatSwitch label="Wish for them on" format={format} onFormat={onFormat} />}
        {tab === 'owned' && collection.records && (
          <FormatSwitch label="Show" format={ownedFormat} onFormat={setOwnedFormat} />
        )}
      </header>

      {tab === 'pick' && <Picker {...props} />}
      {tab === 'owned' && <OwnedWall {...props} order={ownedOrder} format={ownedFormat} byKey={byKey} />}
      {(tab === 'records' || tab === 'similar') && wishes.length === 0 && (
        <div className="wishlist-empty">
          <p>Pick a few records you love: they land here, with links to find a used copy of each.</p>
          <button type="button" className="go" onClick={() => setTab('pick')}>
            Pick records
          </button>
        </div>
      )}
      {tab === 'records' && wishes.length > 0 && shown.length === 0 && (
        <p className="wishlist-none">
          No record wished for on {wishedFormat === 'cd' ? 'CD' : 'vinyl'} yet. Tap ☆{' '}
          {wishedFormat === 'cd' ? 'CD' : 'Vinyl'} on a record.
        </p>
      )}
      {tab === 'records' && shown.length > 0 && (
        <Wall {...props} wishes={shown} order={order} format={wishedFormat} byKey={byKey} />
      )}
      {tab === 'similar' && wishes.length > 0 && <Similar {...props} byKey={byKey} />}
    </section>
  );
}

type WithIndex = WishlistViewProps & {byKey: ReadonlyMap<string, Album>};

/** A sort order, remembered in this browser. */
function useOrder(key: string, first: Order) {
  const [order, setOrder] = useState<Order>(() => {
    const stored = readStored(key);
    return stored && stored in ORDERS ? (stored as Order) : first;
  });
  const change = (next: Order) => {
    setOrder(next);
    writeStored(key, next);
  };
  return [order, change] as const;
}

/** The format of the records that show, remembered in this browser. All of them at first. */
function useShown(key: string) {
  const [format, setFormat] = useState<Format>(() => {
    const stored = readStored(key);
    return stored === 'vinyl' || stored === 'cd' ? stored : 'any';
  });
  const change = (next: Format) => {
    setFormat(next);
    writeStored(key, next);
  };
  return [format, change] as const;
}

/** What to search the shops for: the format that shows, or else the only one the record is wished on. */
function shopFormat(wish: Wish, shown: Format): Format {
  const [medium, ...others] = wishedOn(wish);
  return shown === 'any' && medium !== 'other' && others.length === 0 ? medium : shown;
}

function OrderMenu({order, onOrder}: {order: Order; onOrder: (order: Order) => void}) {
  return (
    <select
      className="wishlist-order"
      aria-label="Sort by"
      title="Sort by"
      value={order}
      onChange={event => onOrder(event.target.value as Order)}
    >
      {Object.entries(ORDERS).map(([key, {label}]) => (
        <option key={key} value={key}>
          {label}
        </option>
      ))}
    </select>
  );
}

/**
 * The top of a record in a sorted grid. A section's heading sits above its first record, like a divider on a record
 * shelf: the grid goes on, so a section of one record does not take a whole row.
 */
function SectionTop({sections, index}: {sections: string[]; index: number}) {
  const section = sections[index];
  const count = sections.filter(other => other === section).length;
  return (
    <div className={`wish-section${sections[index + 1] === section ? ' goes-on' : ''}`}>
      {sections[index - 1] !== section && (
        <h3>
          {section}
          {count > 1 && <span>{count}</span>}
        </h3>
      )}
    </div>
  );
}

/** Every wish at a glance, each with its shops. */
function Wall({
  wishes,
  order,
  wishlist,
  collection,
  owner,
  format,
  selectedId,
  byKey,
  onOpen,
  onArtist,
  onSuggest,
}: WithIndex & {wishes: Wish[]; order: Order}) {
  const sections = wishes.map(ORDERS[order].section);
  return (
    <ul className="wish-wall">
      {wishes.map((wish, index) => {
        const album = byKey.get(wish.key);
        const {artist, title, year} = wish;
        const owned = collection.ownedOn(artist, title);
        const action = album ? `Open ${title}` : `${title} is not on the timeline: ${owner ? 'add' : 'suggest'} it`;
        return (
          <li key={wish.key}>
            <SectionTop sections={sections} index={index} />
            <button
              type="button"
              className={`wish-cover${album && album.id === selectedId ? ' is-selected' : ''}`}
              title={action}
              aria-label={owned ? `${action}. You own it on ${owned}` : action}
              onClick={() => (album ? onOpen(album.id) : onSuggest(`${artist} ${title}`))}
            >
              <MarkedCover owned={collection.mediumsOf(artist, title)}>
                <Cover src={wish.cover} title={title} />
              </MarkedCover>
            </button>
            <button
              type="button"
              className="wish-remove"
              aria-label={`Take ${title} off your wishlist`}
              title="Take off your wishlist"
              onClick={() => wishlist.toggle(wish)}
            >
              ×
            </button>
            <span className="genre-album-title">{title}</span>
            <span className="genre-album-meta">
              <ArtistLink artist={artist} title={title} onArtist={onArtist} />
              {year && ` · ${year}`}
            </span>
            <WishButtons wishlist={wishlist} wish={wish} small />
            <ShopLinks artist={artist} title={title} format={shopFormat(wish, format)} />
          </li>
        );
      })}
    </ul>
  );
}

/** The wishlist as a map with similar records around it, and the same records in a row, the best match first. */
function Similar({allAlbums, wishlist, collection, owner, format, byKey, onOpen, onArtist, onSuggest}: WithIndex) {
  const {wishes} = wishlist;
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const {ownedOn} = collection;
  const owns = useCallback((artist: string, title: string) => ownedOn(artist, title) !== null, [ownedOn]);
  const {suggestions, searching, error} = useSuggestions(wishes, allAlbums, SIZES, owns);
  const picked: Wish | Suggestion | null =
    wishes.find(wish => wish.key === pickedKey) ?? suggestions?.find(item => item.key === pickedKey) ?? null;
  const album = picked ? byKey.get(picked.key) : undefined;
  const titleOf = new Map(wishes.map(wish => [wish.key, wish.title]));
  const like = picked && 'from' in picked ? picked.from.slice(0, 3).map(key => titleOf.get(key)) : [];

  return (
    <div className="wish-similar">
      <div className="wish-stage">
        <WishlistMap wishes={wishes} suggestions={suggestions ?? NONE} pickedKey={pickedKey} onPick={setPickedKey} />
        {picked && (
          <div className="wish-card">
            <Cover src={picked.cover} title={picked.title} />
            <div>
              <b>{picked.title}</b>
              <span className="result-meta">
                <ArtistLink artist={picked.artist} title={picked.title} onArtist={onArtist} />
                {picked.year && ` · ${picked.year}`}
              </span>
              {like.length > 0 && <span className="result-meta">If you like {like.filter(Boolean).join(', ')}</span>}
              <div className="wish-card-actions">
                <WishButtons wishlist={wishlist} wish={wishOf(picked)} />
                {album ? (
                  <button type="button" className="toggle" onClick={() => onOpen(album.id)}>
                    Listen
                  </button>
                ) : (
                  <button
                    type="button"
                    className="toggle"
                    onClick={() => onSuggest(`${picked.artist} ${picked.title}`)}
                    title={owner ? 'Add it to the timeline' : 'Suggest it for the timeline'}
                  >
                    {owner ? 'Add to timeline' : 'Suggest'}
                  </button>
                )}
              </div>
              <ShopLinks artist={picked.artist} title={picked.title} format={format} />
            </div>
            <button type="button" className="round" aria-label="Close" onClick={() => setPickedKey(null)}>
              ×
            </button>
          </div>
        )}
      </div>
      <p className="wish-map-hint">
        {error
          ? `No similar records: ${error}`
          : suggestions === null || searching
            ? 'Finding similar records…'
            : 'Squares are your wishes, circles go with them. A dashed circle is not on the timeline yet.'}
      </p>
      {suggestions && suggestions.length > 0 && (
        <ul className="wish-strip" aria-label="Similar records, the best match first">
          {suggestions.map(item => (
            <li key={item.key}>
              <button
                type="button"
                className="wish-strip-item"
                aria-pressed={item.key === pickedKey}
                onClick={() => setPickedKey(item.key)}
              >
                <Cover src={item.cover} title={item.title} />
                <span className="genre-album-title">{item.title}</span>
                <span className="genre-album-meta">{item.artist}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const NONE: Suggestion[] = [];

/** The records already owned, from Discogs. */
function OwnedWall({collection, order, format, selectedId, byKey, onOpen, onArtist}: WithIndex & {order: Order}) {
  const {records, mediumsOf, ownedOn, reading, error, refresh} = collection;
  const sorted = useMemo(
    () =>
      (records ?? []).filter(({mediums}) => format === 'any' || mediums.includes(format)).sort(ORDERS[order].compare),
    [records, order, format],
  );
  // A whole collection has too many artists for a heading each: one per letter.
  const sections = sorted.map(order === 'artist' ? record => initial(record.artist) : ORDERS[order].section);
  if (!records) {
    return (
      <div className="wishlist-empty">
        <p>
          {reading
            ? 'Reading your collection…'
            : (error ?? 'Discogs is not connected yet: the site needs your personal key, in DISCOGS_TOKEN.')}
        </p>
      </div>
    );
  }
  return (
    <div className="picker">
      <div className="picker-find">
        <p className="field-hint">
          {format === 'any'
            ? `${records.length} records in your Discogs collection.`
            : `${sorted.length} of your ${records.length} records are on ${format === 'cd' ? 'CD' : 'vinyl'}.`}
          {error && ` ${error}`}
        </p>
        <button type="button" className="toggle" onClick={refresh} disabled={reading}>
          {reading ? 'Reading…' : 'Read it again'}
        </button>
      </div>
      <ul className="pick-grid owned-grid">
        {sorted.map(({key, artist, title, year, cover}, index) => {
          const album = byKey.get(key);
          return (
            <li key={key}>
              <SectionTop sections={sections} index={index} />
              <button
                type="button"
                className={`pick wish-cover${album && album.id === selectedId ? ' is-selected' : ''}`}
                disabled={!album}
                title={album ? `Open ${title}` : `${title} is not on the timeline`}
                aria-label={`${title} by ${artist}, on ${ownedOn(artist, title)}`}
                onClick={() => album && onOpen(album.id)}
              >
                <MarkedCover owned={mediumsOf(artist, title)}>
                  <Cover src={album?.spotify?.coverSmall ?? cover} title={title} />
                </MarkedCover>
                <span className="genre-album-title">{title}</span>
              </button>
              <span className="genre-album-meta">
                <ArtistLink artist={artist} title={title} onArtist={onArtist} />
                {year && ` · ${year}`}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Records to tick: the ones you like on Spotify first, or any by name, on the timeline or not. */
function Picker({allAlbums, likes, wishlist, collection, format, onConnect}: WishlistViewProps) {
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
      setFound({query: needle, results: [], error: problem instanceof Error ? problem.message : String(problem)});
    } finally {
      setSearching(false);
    }
  };

  const tile = (wish: Wish, songs = 0) => {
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
            <Cover src={wish.cover} title={wish.title} />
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
      <ul className="pick-grid">{records.map(album => tile(albumWish(album), likes?.get(album.id)?.songs.length))}</ul>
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

function Cover({src, title}: {src: string | null; title: string}) {
  return src ? (
    <img src={src} alt="" loading="lazy" decoding="async" />
  ) : (
    <span className="wish-blank" aria-hidden="true">
      {title}
    </span>
  );
}
