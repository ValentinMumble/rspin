import {useMemo, useState} from 'react';
import {FORMATS, WANTS_FROM_FRANCE} from '../shops';
import {oneOf, useStored} from '../stored';
import {addedOn, countOf, ORDERS, wishedOn, type Order} from '../wishes';
import {Bookmark} from './Bookmark';
import {BuyPlan} from './BuyPlan';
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
  const {wishlist, size, onSize, large} = props;
  const {wishes, plan} = wishlist;
  /** A visitor with no record yet starts on the search. Discogs' list comes a little later than the page. */
  const [adding, setAdding] = useState(wishes.length === 0 && !wishlist.onDiscogs);
  /** Add was tapped: the search takes the typing. Not when the page opens on it, which would bring up a keyboard. */
  const [asked, setAsked] = useState(false);
  const [planning, setPlanning] = useState(false);
  const add = (next: boolean) => {
    setAsked(true);
    setPlanning(false);
    setAdding(next);
  };
  const showPlan = planning && plan !== null;
  const showWall = !adding && !showPlan;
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
          <span className="head-count">
            {countOf(wishes)}
            {fromDiscogs && wishes.length > 0 && ' · '}
          </span>
          {fromDiscogs && wishes.length > 0 && (
            <a
              href={WANTS_FROM_FRANCE}
              target="_blank"
              rel="noreferrer"
              title="Your Discogs wantlist: every copy for sale in France"
            >
              For sale from France
            </a>
          )}
          {wishlist.error && <span className="notice"> {wishlist.error.text}</span>}
        </p>
        <div className="head-controls">
          <button type="button" className="toggle records-add" aria-pressed={adding} onClick={() => add(!adding)}>
            {adding ? (
              <>
                Done<span className="head-more"> adding</span>
              </>
            ) : (
              <>
                + Add<span className="head-more"> records</span>
              </>
            )}
          </button>
          {plan && (
            <button
              type="button"
              className="toggle"
              aria-pressed={showPlan}
              title="Where to buy these records for the least"
              onClick={() => {
                setAdding(false);
                setPlanning(!showPlan);
              }}
            >
              Buy plan
            </button>
          )}
          {!showPlan && <CoverSize size={size} onSize={onSize} />}
          {showWall && wishes.length > 1 && <OrderMenu order={order} orders={ORDER_KEYS} onOrder={setOrder} />}
          {showWall && wishes.length > 0 && (
            <FormatSwitch label="Show" format={shownFormat} onFormat={setShownFormat} />
          )}
        </div>
      </header>

      {adding && <WishlistPicker {...props} large={large} typing={asked} />}
      {showPlan && <BuyPlan plan={plan} wishes={wishes} />}
      {showWall && wishes.length === 0 && (
        <div className="wishlist-empty">
          <p>Pick a few records you love: they land here, with links to find a copy of each.</p>
          <button type="button" className="go" onClick={() => add(true)}>
            Pick records
          </button>
        </div>
      )}
      {showWall && wishes.length > 0 && shown.length === 0 && (
        <p className="wishlist-none">
          No record wished for on {shownFormat === 'cd' ? 'CD' : 'vinyl'} yet. Tap <Bookmark />{' '}
          {shownFormat === 'cd' ? 'CD' : 'Vinyl'} on a record.
        </p>
      )}
      {showWall && shown.length > 0 && <WishlistWall {...props} wishes={shown} order={order} format={shownFormat} />}
    </>
  );
}
