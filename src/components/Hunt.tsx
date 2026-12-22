import {useMemo, useState} from 'react';
import {FORMATS, WANTS_FROM_FRANCE} from '../shops';
import {oneOf, useStored} from '../stored';
import {addedOn, countOf, ORDERS, wishedOn, type Order} from '../wishes';
import {CoverSize} from './CoverSize';
import {FormatSwitch} from './FormatSwitch';
import {OrderMenu} from './OrderMenu';
import type {WithRecords} from './RecordsView';
import {WishlistPicker} from './WishlistPicker';
import {WishlistWall} from './WishlistWall';

const ORDER_KEYS = Object.keys(ORDERS) as Order[];
const FORMAT_KEYS = FORMATS.map(({key}) => key);

/** The records you want: each with its shops, its price and how much you want it, and a search to add more. */
export function Hunt(props: WithRecords) {
  const {wishlist, format, onFormat, size, onSize, large} = props;
  const {wishes} = wishlist;
  /** A visitor with no record yet starts on the search. Discogs' list comes a little later than the page. */
  const [adding, setAdding] = useState(wishes.length === 0 && !wishlist.onDiscogs);
  const [order, setOrder] = useStored('retrospin.wishlist-order', oneOf(ORDER_KEYS, 'added'));
  /** Which records show. Apart from the format new ones are wished on. */
  const [shownFormat, setShownFormat] = useStored('retrospin.wished-format', oneOf(FORMAT_KEYS, 'any'));
  const fromDiscogs = wishlist.onDiscogs || wishes.some(({pressings}) => pressings?.length);
  const shown = useMemo(
    () =>
      wishes
        .filter(wish => shownFormat === 'any' || wishedOn(wish).includes(shownFormat))
        .map(wish => addedOn(wish, shownFormat))
        .sort(ORDERS[order].compare),
    [wishes, shownFormat, order],
  );

  return (
    <>
      <header className="wishlist-head">
        <h2>Hunt</h2>
        <p>
          {countOf(wishes)}
          {fromDiscogs && wishes.length > 0 && (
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
        <button type="button" className="toggle records-add" aria-pressed={adding} onClick={() => setAdding(!adding)}>
          {adding ? 'Done adding' : '+ Add records'}
        </button>
        <CoverSize size={size} onSize={onSize} />
        {!adding && wishes.length > 1 && <OrderMenu order={order} orders={ORDER_KEYS} onOrder={setOrder} />}
        {adding ? (
          <FormatSwitch label="Wish for them on" format={format} onFormat={onFormat} />
        ) : (
          wishes.length > 0 && <FormatSwitch label="Show" format={shownFormat} onFormat={setShownFormat} />
        )}
      </header>

      {adding && <WishlistPicker {...props} large={large} />}
      {!adding && wishes.length === 0 && (
        <div className="wishlist-empty">
          <p>Pick a few records you love: they land here, with links to find a copy of each.</p>
          <button type="button" className="go" onClick={() => setAdding(true)}>
            Pick records
          </button>
        </div>
      )}
      {!adding && wishes.length > 0 && shown.length === 0 && (
        <p className="wishlist-none">
          No record wished for on {shownFormat === 'cd' ? 'CD' : 'vinyl'} yet. Tap ☆{' '}
          {shownFormat === 'cd' ? 'CD' : 'Vinyl'} on a record.
        </p>
      )}
      {!adding && shown.length > 0 && <WishlistWall {...props} wishes={shown} order={order} format={shownFormat} />}
    </>
  );
}
