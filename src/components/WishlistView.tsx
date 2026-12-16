import {useMemo, useState, type CSSProperties} from 'react';
import type {LikesByAlbum} from '../likes';
import type {Collection} from '../owned';
import {FORMATS, WANTS_FROM_FRANCE, type Format} from '../shops';
import {largerBy, SHARP_FROM, SIZES, USUAL} from '../sizes';
import {oneOf, useStored} from '../stored';
import type {Album} from '../types';
import {addedOn, ORDERS, wishedOn, wishKey, type Order} from '../wishes';
import type {Wishlist} from '../wishlist';
import type {OpenArtist} from './ArtistPanel';
import {CoverSize} from './CoverSize';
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

/** For the tabs with a wall of covers. `large` when they are shown larger than Spotify's small ones. */
export type WithSize = {large: boolean};

/** For the tabs that open a record on the timeline: its album there, by wish key. */
export type WithIndex = WishlistViewProps & {byKey: ReadonlyMap<string, Album>};

const TABS = ['records', 'similar', 'pick', 'owned'] as const;
type Tab = (typeof TABS)[number];

const ORDER_KEYS = Object.keys(ORDERS) as Order[];
const FORMAT_KEYS = FORMATS.map(({key}) => key);

export function WishlistView(props: WishlistViewProps) {
  const {allAlbums, wishlist, collection, owner, format, onFormat} = props;
  const {wishes} = wishlist;
  /** It opens on Pick for a visitor with no record yet. Discogs' list comes a little later than the page. */
  const [hadRecords] = useState(wishes.length > 0);
  const [picked, setTab] = useStored<Tab | null>(
    'retrospin.wishlist-tab',
    kept => TABS.find(name => name === kept) ?? null,
  );
  const hasOwned = owner || collection.records !== null;
  /** Known from the kept list, before Discogs answers: the link under the title does not push the records down later. */
  const fromDiscogs = wishlist.onDiscogs || wishes.some(({pressings}) => pressings?.length);
  const first = hadRecords || wishlist.onDiscogs ? 'records' : 'pick';
  const tab = !picked || (picked === 'owned' && !hasOwned) ? first : picked;
  const [order, setOrder] = useStored('retrospin.wishlist-order', oneOf(ORDER_KEYS, 'added'));
  const [ownedOrder, setOwnedOrder] = useStored('retrospin.owned-order', oneOf(ORDER_KEYS, 'artist'));
  /** Which records show. Apart from the format new ones are wished on. */
  const [wishedFormat, setWishedFormat] = useStored('retrospin.wished-format', oneOf(FORMAT_KEYS, 'any'));
  const [ownedFormat, setOwnedFormat] = useStored('retrospin.owned-format', oneOf(FORMAT_KEYS, 'any'));
  const [size, setSize] = useStored('retrospin.cover-size', oneOf(SIZES, USUAL));
  const large = largerBy(size) >= SHARP_FROM;
  const shown = useMemo(
    () =>
      wishes
        .filter(wish => wishedFormat === 'any' || wishedOn(wish).includes(wishedFormat))
        .map(wish => addedOn(wish, wishedFormat))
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
    ...(hasOwned ? ([['owned', 'Owned']] as [Tab, string][]) : []),
  ];

  return (
    <section
      className="wishlist"
      aria-labelledby="wishlist-title"
      style={{'--larger': largerBy(size)} as CSSProperties}
    >
      <header className="wishlist-head">
        <h2 id="wishlist-title">{tab === 'owned' ? 'Owned' : 'Wishlist'}</h2>
        <p>
          {tab === 'owned' ? collection.records && countOf(collection.records) : countOf(wishes)}
          {tab !== 'owned' && fromDiscogs && wishes.length > 0 && (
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
        {tab !== 'similar' && <CoverSize size={size} onSize={setSize} />}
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

      {tab === 'pick' && <WishlistPicker {...props} large={large} />}
      {tab === 'owned' && <OwnedWall {...props} large={large} order={ownedOrder} format={ownedFormat} byKey={byKey} />}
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
        <WishlistWall {...props} large={large} wishes={shown} order={order} format={wishedFormat} byKey={byKey} />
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
