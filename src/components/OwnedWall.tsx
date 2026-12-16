import {useMemo} from 'react';
import {initial, ORDERS, type Order} from '../wishes';
import {ArtistLink} from './ArtistPanel';
import {Cover} from './Cover';
import {MarkedCover} from './Marks';
import {SectionTop} from './SectionTop';
import type {WithIndex} from './WishlistView';

/** The records already owned, from Discogs. */
export function OwnedWall({
  collection,
  order,
  format,
  selectedId,
  byKey,
  onOpen,
  onArtist,
}: WithIndex & {order: Order}) {
  const {records, mediumsOf, ownedOn, reading, error, refresh} = collection;
  const sorted = useMemo(
    () =>
      (records ?? []).filter(({mediums}) => format === 'any' || mediums.includes(format)).sort(ORDERS[order].compare),
    [records, order, format],
  );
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
        <p className="field-hint">
          {format === 'any'
            ? `${records.length} records in your Discogs collection.`
            : `${sorted.length} of your ${records.length} records are on ${format === 'cd' ? 'CD' : 'vinyl'}.`}
          {error && ` ${error}`}
        </p>
        <button type="button" className="toggle" onClick={refresh} disabled={reading}>
          {reading ? 'Reading…' : 'Read it again'}
        </button>
      </div>
      <ul className="pick-grid owned-grid">
        {sorted.map(({key, artist, title, year, cover}, index) => {
          const album = byKey.get(key);
          return (
            <li key={key}>
              <SectionTop sections={sections} index={index} />
              <button
                type="button"
                className={`pick wish-cover${album && album.id === selectedId ? ' is-selected' : ''}`}
                disabled={!album}
                title={album ? `Open ${title}` : `${title} is not on the timeline`}
                aria-label={`${title} by ${artist}, on ${ownedOn(artist, title)}`}
                onClick={() => album && onOpen(album.id)}
              >
                <MarkedCover owned={mediumsOf(artist, title)}>
                  <Cover src={album?.spotify?.coverSmall ?? cover} title={title} />
                </MarkedCover>
                <span className="genre-album-title">{title}</span>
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
