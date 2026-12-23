import {useMemo, useState} from 'react';
import type {Suggestion} from '../similar';
import {wishOf} from '../wishes';
import {ArtistLink} from './ArtistPanel';
import {Cover} from './Cover';
import {RecordStars} from './RecordStars';
import {ShopLinks} from './ShopLinks';
import {WishButtons} from './WishButtons';
import {WishlistMap} from './WishlistMap';
import type {WithIndex} from './RecordsView';

const NONE: Suggestion[] = [];

/** The records you love as a map with similar records around them, and the same records in a row, the best match first. */
export function WishlistSimilar({
  wishlist,
  seeds,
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
  /** The records suggestions start from. */
  seeds: {key: string; artist: string; title: string; year: number | null; cover: string | null}[];
  suggestions: Suggestion[] | null;
  searching: boolean;
  error: string | null;
}) {
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  // One that nothing is closest to would only take room.
  const shown = useMemo(() => {
    const brings = new Set(suggestions?.map(({from}) => from[0]));
    return seeds.filter(record => brings.has(record.key));
  }, [seeds, suggestions]);
  const suggested = suggestions?.find(item => item.key === pickedKey);
  const picked = shown.find(record => record.key === pickedKey) ?? suggested ?? null;
  const album = picked ? byKey.get(picked.key) : undefined;
  const titleOf = new Map(seeds.map(record => [record.key, record.title]));
  const like = suggested ? suggested.from.slice(0, 3).map(key => titleOf.get(key)) : [];

  const open = () => {
    if (album) onOpen(album.id);
    else if (picked) onSuggest(`${picked.artist} ${picked.title}`);
  };

  return (
    <div className="wish-similar">
      <div className="wish-stage">
        <WishlistMap wishes={shown} suggestions={suggestions ?? NONE} pickedKey={pickedKey} onPick={setPickedKey} />
        {picked && (
          // Listen does the same, for the keyboard.
          <div
            className="wish-card"
            onClick={event => {
              if (!(event.target as Element).closest('a, button')) open();
            }}
          >
            <Cover src={picked.cover} title={picked.title} />
            <div>
              <b>{picked.title}</b>
              <span className="result-meta">
                <ArtistLink artist={picked.artist} title={picked.title} onArtist={onArtist} />
                {picked.year && ` · ${picked.year}`}
              </span>
              {like.length > 0 && <span className="result-meta">If you like {like.filter(Boolean).join(', ')}</span>}
              <RecordStars
                key={picked.key}
                artist={picked.artist}
                title={picked.title}
                owner={owner}
                collection={collection}
                wishlist={wishlist}
              />
              <div className="wish-card-actions">
                {collection.ownedOn(picked.artist, picked.title) ? (
                  <span className="cover-owned">On your shelf</span>
                ) : (
                  <WishButtons wishlist={wishlist} wish={wishOf(picked)} />
                )}
                {album ? (
                  <button type="button" className="toggle" onClick={open}>
                    Listen
                  </button>
                ) : (
                  <button
                    type="button"
                    className="toggle"
                    onClick={open}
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
            : 'Squares are your records, circles go with them. A dashed circle is not on the timeline yet.'}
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
