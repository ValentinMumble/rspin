import {useMemo, useState, type ReactNode} from 'react';
import type {Suggestion} from '../similar';
import {useDrawer} from '../useDrawer';
import {wishOf} from '../wishes';
import {ArtistLink} from './ArtistPanel';
import {CommunityRating} from './CommunityRating';
import {Cover} from './Cover';
import {RecordStars} from './RecordStars';
import {ShopLinks} from './ShopLinks';
import {WishButtons} from './WishButtons';
import {WishlistMap} from './WishlistMap';
import type {WithIndex} from './RecordsView';

const NONE: Suggestion[] = [];

/** A record of the map: one of yours, or one suggested. */
export interface MapRecord {
  key: string;
  artist: string;
  title: string;
  year: number | null;
  cover: string | null;
  rating?: number;
}

/** The card of a record of the map, a drawer on phones. The map stays in use behind it. */
function WishCard({onOpen, onClose, children}: {onOpen: () => void; onClose: () => void; children: ReactNode}) {
  const {drawerRef, close} = useDrawer<HTMLDivElement>(onClose);
  return (
    // Listen does the same, for the keyboard.
    <div
      ref={drawerRef}
      className="wish-card drawer"
      onClick={event => {
        if (!(event.target as Element).closest('a, button')) onOpen();
      }}
    >
      <div className="drawer-bar drawer-only" />
      {children}
      <button type="button" className="round" aria-label="Close" onClick={close}>
        ×
      </button>
    </div>
  );
}

/** The records you love as a map with similar records around them, and the same records in a row, the best match first. */
export function WishlistSimilar({
  wishlist,
  seeds,
  suggestions,
  searching,
  error,
  around,
  onAround,
  owner,
  collection,
  format,
  byKey,
  onOpen,
  onArtist,
  onSuggest,
}: WithIndex & {
  /** The records suggestions start from. */
  seeds: MapRecord[];
  suggestions: Suggestion[] | null;
  searching: boolean;
  error: string | null;
  /** The only record the map is about, or null for all of them. */
  around: MapRecord | null;
  onAround: (record: MapRecord | null) => void;
}) {
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  // One that nothing is closest to would only take room.
  const shown = useMemo(() => {
    if (around) return [around];
    const brings = new Set(suggestions?.map(({from}) => from[0]));
    return seeds.filter(record => brings.has(record.key));
  }, [seeds, suggestions, around]);
  const suggested = suggestions?.find(item => item.key === pickedKey);
  const picked = shown.find(record => record.key === pickedKey) ?? suggested ?? null;
  const album = picked ? byKey.get(picked.key) : undefined;
  const titleOf = new Map(seeds.map(record => [record.key, record.title]));
  const like = suggested && !around ? suggested.from.slice(0, 3).map(key => titleOf.get(key)) : [];

  const open = () => {
    if (album) onOpen(album.id);
    else if (picked) onSuggest(`${picked.artist} ${picked.title}`);
  };

  const goAround = (record: MapRecord | null) => {
    setPickedKey(null);
    onAround(record);
  };

  return (
    <div className="wish-similar">
      <div className="wish-stage">
        <WishlistMap wishes={shown} suggestions={suggestions ?? NONE} pickedKey={pickedKey} onPick={setPickedKey} />
        {around && (
          <button type="button" className="toggle wish-back" onClick={() => goAround(null)}>
            ‹ All your records
          </button>
        )}
        {picked && (
          <WishCard onOpen={open} onClose={() => setPickedKey(null)}>
            <Cover src={picked.cover} title={picked.title} />
            <div>
              <b>{picked.title}</b>
              <span className="result-meta">
                <ArtistLink artist={picked.artist} title={picked.title} onArtist={onArtist} />
                {picked.year && ` · ${picked.year}`}
              </span>
              {like.length > 0 && <span className="result-meta">If you like {like.filter(Boolean).join(', ')}</span>}
              <span className="result-meta">
                Discogs <CommunityRating artist={picked.artist} title={picked.title} />
              </span>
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
                {picked.key !== around?.key && (
                  <button
                    type="button"
                    className="toggle"
                    onClick={() => goAround(picked)}
                    title={`Only the records that go with ${picked.title}`}
                  >
                    More like this
                  </button>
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
          </WishCard>
        )}
      </div>
      <p className="wish-map-hint">
        {error
          ? `No similar records: ${error}`
          : suggestions === null || searching
            ? 'Finding similar records…'
            : around
              ? suggestions.length === 0
                ? `Nothing found that goes with ${around.title} yet.`
                : `${suggestions.length} records that go with ${around.title}. A dashed circle is not on the timeline yet.`
              : 'Tap a record, then More like this. A dashed circle is not on the timeline yet.'}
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
