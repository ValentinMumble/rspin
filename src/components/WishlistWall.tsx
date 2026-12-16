import {sharpCover} from '../sizes';
import type {Wish} from '../types';
import {useInSteps} from '../useInSteps';
import {ORDERS, wishedOn, type Order} from '../wishes';
import type {Format} from '../shops';
import {ArtistLink} from './ArtistPanel';
import {Cover} from './Cover';
import {MarkedCover} from './Marks';
import {SectionTop} from './SectionTop';
import {ShopLinks} from './ShopLinks';
import {WishButtons} from './WishButtons';
import type {WithIndex, WithSize} from './WishlistView';

/** Every wish at a glance, each with its shops. */
export function WishlistWall({
  wishes,
  order,
  wishlist,
  collection,
  owner,
  format,
  large,
  selectedId,
  byKey,
  onOpen,
  onArtist,
  onSuggest,
}: WithIndex & WithSize & {wishes: Wish[]; order: Order}) {
  const sections = wishes.map(ORDERS[order].section);
  const drawn = useInSteps(wishes);
  return (
    <ul className="wish-wall">
      {drawn.map((wish, index) => {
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
                <Cover src={large ? sharpCover(wish.cover, album) : wish.cover} title={title} />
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
            <span className={`genre-album-title${album ? '' : ' is-elsewhere'}`}>{title}</span>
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

/** What to search the shops for: the format that shows, or else the only one the record is wished on. */
function shopFormat(wish: Wish, shown: Format): Format {
  const [medium, ...others] = wishedOn(wish);
  return shown === 'any' && medium !== 'other' && others.length === 0 ? medium : shown;
}
