import {mediumNames} from '../owned';
import type {Medium, Wish} from '../types';
import type {Wishlist} from '../wishlist';
import {Bookmark} from './Bookmark';

const WISHABLE: [Medium, string][] = [
  ['vinyl', 'Vinyl'],
  ['cd', 'CD'],
  ['other', 'Other'],
];

/** Puts a record on the wishlist on vinyl, on CD or on both, or takes it off. `small` goes under a cover. */
export function WishButtons({wishlist, wish, small = false}: {wishlist: Wishlist; wish: Wish; small?: boolean}) {
  const wished = wishlist.mediumsOf(wish.key);
  return (
    <div className={`wish-on${small ? ' is-small' : ''}`} role="group" aria-label={`Wish for ${wish.title} on`}>
      {WISHABLE.filter(([medium]) => medium !== 'other' || wished.includes('other')).map(([medium, label]) => {
        const on = wished.includes(medium);
        const name = mediumNames([medium]);
        return (
          <button
            key={medium}
            type="button"
            className={small ? undefined : 'toggle wish-button'}
            aria-pressed={on}
            title={on ? `On your wishlist, on ${name}: take it off` : `Add to your wishlist, on ${name}`}
            onClick={() => wishlist.toggle(wish, medium)}
          >
            <Bookmark filled={on} /> {label}
          </button>
        );
      })}
    </div>
  );
}
