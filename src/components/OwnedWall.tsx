import {useMemo} from 'react';
import {sharpCover} from '../sizes';
import {useInSteps} from '../useInSteps';
import {addedOn, initial, ORDERS, type Order} from '../wishes';
import {ArtistLink} from './ArtistPanel';
import {Cover} from './Cover';
import {MarkedCover} from './Marks';
import {SectionTop} from './SectionTop';
import type {WithIndex, WithSize} from './WishlistView';

/** The records already owned, from Discogs. */
export function OwnedWall({
  collection,
  owner,
  order,
  format,
  large,
  selectedId,
  byKey,
  onOpen,
  onArtist,
  onSuggest,
}: WithIndex & WithSize & {order: Order}) {
  const {records, mediumsOf, ownedOn, reading, news, error, refresh} = collection;
  const sorted = useMemo(
    () =>
      (records ?? [])
        .filter(({mediums}) => format === 'any' || mediums.includes(format))
        .map(record => addedOn(record, format))
        .sort(ORDERS[order].compare),
    [records, order, format],
  );
  const drawn = useInSteps(sorted);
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
        <p className="field-hint" aria-live="polite">
          {format === 'any'
            ? 'Your Discogs collection.'
            : `${sorted.length} of your ${records.length} records are on ${format === 'cd' ? 'CD' : 'vinyl'}.`}
          {(error ?? news) && ` ${error ?? news}`}
          {sorted.some(({key}) => !byKey.has(key)) && (
            <>
              {' '}
              <span className="elsewhere-mark">+</span> is not on the timeline yet.
            </>
          )}
        </p>
        <button type="button" className="toggle" onClick={refresh} disabled={reading}>
          {reading ? 'Reading…' : 'Read it again'}
        </button>
      </div>
      <ul className="pick-grid owned-grid">
        {drawn.map(({key, artist, title, year, cover}, index) => {
          const album = byKey.get(key);
          const small = album?.spotify?.coverSmall ?? cover;
          const action = album ? `Open ${title}` : `${title} is not on the timeline: ${owner ? 'add' : 'suggest'} it`;
          return (
            <li key={key}>
              <SectionTop sections={sections} index={index} />
              <button
                type="button"
                className={`pick wish-cover${album && album.id === selectedId ? ' is-selected' : ''}`}
                title={action}
                aria-label={`${action}. By ${artist}, on ${ownedOn(artist, title)}`}
                onClick={() => (album ? onOpen(album.id) : onSuggest(`${artist} ${title}`))}
              >
                <MarkedCover owned={mediumsOf(artist, title)}>
                  <Cover src={large ? sharpCover(small, album) : small} title={title} />
                </MarkedCover>
                <span className={`genre-album-title${album ? '' : ' is-elsewhere'}`}>{title}</span>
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
