import type {Wish} from '../types';
import type {Wishlist} from '../wishlist';

const STARS = [1, 2, 3, 4, 5];

/** How much a record is wanted, one to five, kept on Discogs for the owner. Tapping the same star again clears it. */
export function Priority({wishlist, wish}: {wishlist: Wishlist; wish: Wish}) {
  const rating = wish.rating ?? 0;
  return (
    <div className="priority" role="group" aria-label={`How much you want ${wish.title}`}>
      {STARS.map(star => (
        <button
          key={star}
          type="button"
          aria-pressed={star <= rating}
          aria-label={star === rating ? `Priority ${star} of 5: clear it` : `Priority ${star} of 5`}
          title={star === rating ? 'Clear the priority' : `Priority ${star} of 5`}
          onClick={() => wishlist.rate(wish, star === rating ? 0 : star)}
        >
          {star <= rating ? '★' : '☆'}
        </button>
      ))}
    </div>
  );
}
