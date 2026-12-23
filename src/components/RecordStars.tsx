import {useState} from 'react';
import type {Collection} from '../owned';
import {ownedOf} from '../releases';
import {finderOf, wishKey} from '../wishes';
import type {Wishlist} from '../wishlist';
import {Stars} from './Stars';

/** The stars of a record you own, or how much you want one of your hunt. Nothing for any other. */
export function RecordStars({
  artist,
  title,
  owner,
  collection,
  wishlist,
}: {
  artist: string;
  title: string;
  owner: boolean;
  collection: Collection;
  wishlist: Wishlist;
}) {
  const [rated, setRated] = useState(false);
  const [record] = ownedOf(collection.records ?? [], artist, title);
  if (record) {
    if (!owner || !record.copies?.length) return null;
    return (
      <>
        <Stars
          label={`Your stars for ${title}`}
          name="Rating"
          rating={record.rating}
          onRate={rating => {
            setRated(true);
            collection.rate(record, rating);
          }}
        />
        {rated && collection.error && <p className="field-hint">{collection.error}.</p>}
      </>
    );
  }
  const wish = finderOf(wishlist.wishes)(wishKey(artist, title));
  if (!wish) return null;
  return (
    <Stars
      label={`How much you want ${title}`}
      name="Priority"
      rating={wish.rating}
      onRate={rating => wishlist.rate(wish, rating)}
    />
  );
}
