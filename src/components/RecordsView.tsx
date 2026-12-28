import {useMemo, type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {readFound} from '../covers';
import {useKeptCovers} from '../kept-covers';
import type {LikesByAlbum} from '../likes';
import type {Collection} from '../owned';
import type {Format} from '../shops';
import {largerBy, SHARP_FROM, SIZES, USUAL} from '../sizes';
import {oneOf, useStored} from '../stored';
import type {Album} from '../types';
import {useMedia} from '../useMedia';
import type {PlacedOf} from '../usePlacing';
import {backToTop} from '../views';
import {wishKey} from '../wishes';
import type {Wishlist} from '../wishlist';
import type {OpenArtist} from './ArtistPanel';
import {Discover} from './Discover';
import {Hunt} from './Hunt';
import {Shelf} from './Shelf';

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
  /** How far a record is on its way to the timeline. */
  placedOf: PlacedOf;
  /** Connects Spotify, when the visitor has not. */
  onConnect: (() => void) | null;
}

/** For the walls of covers. `large` when they are shown larger than Spotify's small ones. */
export type WithSize = {large: boolean};

/** For the parts that open a record on the timeline: its album there, by wish key. */
export type WithIndex = WishlistViewProps & {byKey: ReadonlyMap<string, Album>};

/** What the parts share: the cover size, and a way to go to another part. */
export type WithRecords = WithIndex & {
  size: string;
  onSize: (size: string) => void;
  large: boolean;
};

const SECTIONS = ['shelf', 'hunt', 'discover'] as const;
type Section = (typeof SECTIONS)[number];

/** Shelf: the records you own. Hunt: the ones you want. Discover: the ones to get next. */
export function RecordsView(props: WishlistViewProps & {menuPlace: HTMLElement | null}) {
  const phone = useMedia('(max-width: 760px)');
  const {allAlbums, wishlist, collection, owner, menuPlace} = props;
  const hasShelf = owner || collection.records !== null;
  const [picked, setSection] = useStored<Section>('retrospin.records-section', oneOf(SECTIONS, 'shelf'));
  const section = picked === 'shelf' && !hasShelf ? 'hunt' : picked;
  const [size, setSize] = useStored('retrospin.cover-size', oneOf(SIZES, USUAL));
  const byKey = useMemo(
    () => new Map(allAlbums.map(album => [wishKey(album.artist, album.title), album] as const)),
    [allAlbums],
  );
  const {records} = collection;
  const covers = useMemo(() => {
    const found = readFound();
    const shelf = (records ?? []).flatMap(({key, cover}) => [byKey.get(key)?.spotify?.coverSmall ?? cover, found[key]]);
    return [...shelf, ...wishlist.wishes.map(({cover}) => cover)];
  }, [records, wishlist.wishes, byKey]);
  useKeptCovers('records', covers);
  const shared: WithRecords = {
    ...props,
    byKey,
    size,
    onSize: setSize,
    large: largerBy(size) >= SHARP_FROM,
  };
  const counts: Record<Section, number | null> = {
    shelf: collection.records?.length ?? null,
    hunt: wishlist.wishes.length,
    discover: null,
  };
  const labels: Record<Section, string> = {shelf: 'Shelf', hunt: 'Hunt', discover: 'Discover'};

  const menu = (
    <nav className="records-menu" aria-label="Records">
      {SECTIONS.filter(key => key !== 'shelf' || hasShelf).map(key => (
        <button
          key={key}
          type="button"
          aria-pressed={section === key}
          onClick={() => {
            if (section !== key) setSection(key);
            else backToTop();
          }}
        >
          <span>{labels[key]}</span>
          {counts[key] !== null && <span className="records-count">{counts[key]}</span>}
        </button>
      ))}
    </nav>
  );

  return (
    <section className="wishlist records" aria-label="Records" style={{'--larger': largerBy(size)} as CSSProperties}>
      {phone && menuPlace ? createPortal(menu, menuPlace) : menu}
      <div className="records-main">
        {section === 'shelf' && <Shelf {...shared} />}
        {section === 'hunt' && <Hunt {...shared} />}
        {section === 'discover' && <Discover {...shared} />}
      </div>
    </section>
  );
}
