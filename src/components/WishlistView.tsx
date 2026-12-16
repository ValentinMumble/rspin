import {useMemo, useState} from 'react';
import type {LikesByAlbum} from '../likes';
import type {Collection} from '../owned';
import {WANTS_FROM_FRANCE, type Format} from '../shops';
import {readStored, writeStored} from '../stored';
import type {Album} from '../types';
import {ORDERS, wishedOn, wishKey, type Order} from '../wishes';
import type {Wishlist} from '../wishlist';
import type {OpenArtist} from './ArtistPanel';
import {FormatSwitch} from './FormatSwitch';
import {OwnedWall} from './OwnedWall';
import {WishlistPicker} from './WishlistPicker';
import {WishlistSimilar} from './WishlistSimilar';
import {WishlistWall} from './WishlistWall';

export interface WishlistViewProps {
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

/** For the tabs that open a record on the timeline: its album there, by wish key. */
export type WithIndex = WishlistViewProps & {byKey: ReadonlyMap<string, Album>};

type Tab = 'records' | 'similar' | 'pick' | 'owned';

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
        <h2 id="wishlist-title">{tab === 'owned' ? 'Owned' : 'Wishlist'}</h2>
        <p>
          {tab === 'owned' ? collection.records && countOf(collection.records) : countOf(wishes)}
          {tab !== 'owned' && wishlist.onDiscogs && wishes.length > 0 && (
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

      {tab === 'pick' && <WishlistPicker {...props} />}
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
        <WishlistWall {...props} wishes={shown} order={order} format={wishedFormat} byKey={byKey} />
      )}
      {tab === 'similar' && wishes.length > 0 && <WishlistSimilar {...props} byKey={byKey} />}
    </section>
  );
}

/** "12 records, 1967 to 1994" */
function countOf(records: {year: number | null}[]) {
  if (records.length === 0) return 'No record yet';
  const years = records.flatMap(({year}) => year ?? []);
  const span = years.length > 1 ? `, ${Math.min(...years)} to ${Math.max(...years)}` : '';
  return `${records.length} ${records.length === 1 ? 'record' : 'records'}${span}`;
}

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
