import {useMemo, useState} from 'react';
import type {Suggestion} from '../similar';
import type {Owned, Wish} from '../types';
import {wishOf} from '../wishes';
import {ArtistLink} from './ArtistPanel';
import {Cover} from './Cover';
import {ShopLinks} from './ShopLinks';
import {WishButtons} from './WishButtons';
import {WishlistMap} from './WishlistMap';
import type {WithIndex} from './RecordsView';

const NONE: Suggestion[] = [];

/** The records wanted or loved as a map with similar records around them, and the same records in a row, the best match first. */
export function WishlistSimilar({
  wishlist,
  wishes,
  loved,
  suggestions,
  searching,
  error,
  owner,
  collection,
  format,
  byKey,
  onOpen,
  onArtist,
  onSuggest,
}: WithIndex & {
  wishes: Wish[];
  loved: Owned[];
  suggestions: Suggestion[] | null;
  searching: boolean;
  error: string | null;
}) {
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  // A loved record that brings nothing would only take room.
  const shown = useMemo(() => {
    const brings = new Set(suggestions?.flatMap(({from}) => from.slice(0, 2)));
    return [...wishes, ...loved.filter(record => brings.has(record.key))];
  }, [wishes, loved, suggestions]);
  const picked: Wish | Owned | Suggestion | null =
    shown.find(record => record.key === pickedKey) ?? suggestions?.find(item => item.key === pickedKey) ?? null;
  const album = picked ? byKey.get(picked.key) : undefined;
  const titleOf = new Map(shown.map(record => [record.key, record.title]));
  const like = picked && 'from' in picked ? picked.from.slice(0, 3).map(key => titleOf.get(key)) : [];

  return (
    <div className="wish-similar">
      <div className="wish-stage">
        <WishlistMap wishes={shown} suggestions={suggestions ?? NONE} pickedKey={pickedKey} onPick={setPickedKey} />
        {picked && (
          <div className="wish-card">
            <Cover src={picked.cover} title={picked.title} />
            <div>
              <b>{picked.title}</b>
              <span className="result-meta">
                <ArtistLink artist={picked.artist} title={picked.title} onArtist={onArtist} />
                {picked.year && ` · ${picked.year}`}
              </span>
              {like.length > 0 && <span className="result-meta">If you like {like.filter(Boolean).join(', ')}</span>}
              <div className="wish-card-actions">
                {collection.ownedOn(picked.artist, picked.title) ? (
                  <span className="cover-owned">On your shelf</span>
                ) : (
                  <WishButtons wishlist={wishlist} wish={wishOf(picked)} />
                )}
                {album ? (
                  <button type="button" className="toggle" onClick={() => onOpen(album.id)}>
                    Listen
                  </button>
                ) : (
                  <button
                    type="button"
                    className="toggle"
                    onClick={() => onSuggest(`${picked.artist} ${picked.title}`)}
                    title={owner ? 'Add it to the timeline' : 'Suggest it for the timeline'}
                  >
                    {owner ? 'Add to timeline' : 'Suggest'}
                  </button>
                )}
              </div>
              <ShopLinks artist={picked.artist} title={picked.title} format={format} />
            </div>
            <button type="button" className="round" aria-label="Close" onClick={() => setPickedKey(null)}>
              ×
            </button>
          </div>
        )}
      </div>
      <p className="wish-map-hint">
        {error
          ? `No similar records: ${error}`
          : suggestions === null || searching
            ? 'Finding similar records…'
            : 'Squares are records you want or love, circles go with them. A dashed circle is not on the timeline yet.'}
      </p>
      {/* There while the records are looked for, so the map keeps its size. */}
      {(searching || (suggestions && suggestions.length > 0)) && (
        <ul className="wish-strip" aria-label="Similar records, the best match first">
          {suggestions?.map(item => (
            <li key={item.key}>
              <button
                type="button"
                className="wish-strip-item"
                aria-pressed={item.key === pickedKey}
                onClick={() => setPickedKey(item.key)}
              >
                <Cover src={item.cover} title={item.title} />
                <span className="genre-album-title">{item.title}</span>
                <span className="genre-album-meta">{item.artist}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
