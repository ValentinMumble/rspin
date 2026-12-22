import {useEffect, useMemo, useState} from 'react';
import {fetchArtist} from '../api';
import {useBackdrop} from '../backdrop';
import {normalize} from '../likes';
import {ofTheDay, pickOne} from '../shelf';
import {artistKeys, loadSimilar} from '../similar';
import type {ArtistRecord} from '../types';
import {useMedia} from '../useMedia';
import {wishKey, wishOf} from '../wishes';
import {ArtistLink} from './ArtistPanel';
import {Cover} from './Cover';
import type {WithRecords} from './RecordsView';
import {ShelfCards} from './ShelfCards';
import {WishlistSimilar} from './WishlistSimilar';

/** A record of the shelf or the hunt, as Discover shows it. */
interface Pick {
  key: string;
  artist: string;
  title: string;
  year: number | null;
  cover: string | null;
}

/** Records with the ones that go with them: a vibe of the day, a map around the hunt, and the albums left to get. */
export function Discover(props: WithRecords & {vibe: string | null}) {
  const {wishlist, collection} = props;
  /** No room beside the shelf: its cards come here. */
  const narrow = useMedia('(max-width: 1100px)');
  return (
    <>
      <header className="wishlist-head">
        <h2>Discover</h2>
        <p>From your shelf and your hunt, new every day</p>
      </header>
      <div className="discover">
        <Vibe {...props} />
        {narrow && collection.records && <ShelfCards {...props} records={collection.records} />}
        <CompleteSet {...props} />
        {wishlist.wishes.length > 0 && (
          <section className="discover-map" aria-labelledby="discover-map-title">
            <h3 id="discover-map-title">Around your hunt</h3>
            <WishlistSimilar {...props} />
          </section>
        )}
      </div>
    </>
  );
}

/** One record, and up to four of yours by similar artists: to play one after the other. */
function Vibe({
  vibe,
  collection,
  wishlist,
  byKey,
  owner,
  onOpen,
  onSuggest,
  onArtist,
}: WithRecords & {vibe: string | null}) {
  const pool: Pick[] = useMemo(() => collection.records ?? wishlist.wishes, [collection.records, wishlist.wishes]);
  const [today] = useState(() => new Date());
  const [chosen, setChosen] = useState<string | null>(vibe);
  const [shownVibe, setShownVibe] = useState(vibe);
  // Coming from the shelf's "Goes with it": that record.
  if (vibe !== shownVibe) {
    setShownVibe(vibe);
    setChosen(vibe);
  }
  const seed =
    pool.find(({key}) => key === chosen) ??
    ofTheDay(
      pool.filter(({key}) => byKey.has(key)),
      today,
    ) ??
    pool[0];
  const [mates, setMates] = useState<{seed: string; records: Pick[]} | null>(null);
  useBackdrop(seed && (byKey.get(seed.key)?.spotify?.coverSmall ?? seed.cover));

  useEffect(() => {
    if (!seed) return;
    let wanted = true;
    const find = async () => {
      const similar = (await loadSimilar([seed.artist])).get(seed.artist) ?? [];
      const rank = new Map(similar.map(({name}, index) => [normalize(name), index]));
      const rankOf = (artist: string) => Math.min(...[...artistKeys(artist)].map(key => rank.get(key) ?? Infinity));
      const others = pool.filter(record => record.key !== seed.key);
      const close = others
        .filter(record => Number.isFinite(rankOf(record.artist)))
        .sort((first, second) => rankOf(first.artist) - rankOf(second.artist));
      // Too few by similar artists: the ones of the same scene, the closest years first.
      const scene = byKey.get(seed.key)?.scene;
      const near = others
        .filter(record => !close.includes(record) && scene && byKey.get(record.key)?.scene === scene)
        .sort(
          (first, second) =>
            Math.abs((first.year ?? 0) - (seed.year ?? 0)) - Math.abs((second.year ?? 0) - (seed.year ?? 0)),
        );
      if (wanted) setMates({seed: seed.key, records: [...close, ...near].slice(0, 4)});
    };
    find().catch(() => wanted && setMates({seed: seed.key, records: []}));
    return () => {
      wanted = false;
    };
  }, [seed, pool, byKey]);

  if (!seed) return null;
  const open = (record: Pick) => {
    const album = byKey.get(record.key);
    if (album) onOpen(album.id);
    else onSuggest(`${record.artist} ${record.title}`);
  };
  const album = byKey.get(seed.key);
  const found = mates?.seed === seed.key ? mates.records : null;
  const from = collection.records ? 'your shelf' : 'your hunt';

  return (
    <section className="vibe" aria-labelledby="vibe-title">
      <h3 id="vibe-title">
        {chosen === vibe && vibe ? `Goes with it, from ${from}` : `Vibe of the day, from ${from}`}
      </h3>
      <div className="vibe-body">
        <button type="button" className="vibe-seed" onClick={() => open(seed)} title={`Open ${seed.title}`}>
          <Cover src={album?.spotify?.cover ?? seed.cover} title={seed.title} />
        </button>
        <div className="vibe-text">
          <b>{seed.title}</b>
          <span className="genre-album-meta">
            <ArtistLink artist={seed.artist} title={seed.title} onArtist={onArtist} />
            {seed.year && ` · ${seed.year}`}
          </span>
          <span className="field-hint">
            {found === null
              ? 'Finding the ones that go with it…'
              : found.length
                ? `Plays well with ${found.length === 1 ? 'one more' : `${found.length} more`} of yours:`
                : 'Nothing of yours sounds close yet.'}
          </span>
          <ul className="vibe-mates">
            {found?.map(record => (
              <li key={record.key}>
                <button type="button" onClick={() => open(record)} title={`${record.title}, ${record.artist}`}>
                  <Cover src={byKey.get(record.key)?.spotify?.coverSmall ?? record.cover} title={record.title} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flow-actions">
        <button type="button" className="go" onClick={() => open(seed)}>
          {album ? 'Listen' : owner ? 'Add to timeline' : 'Suggest'}
        </button>
        <button type="button" className="toggle" onClick={() => setChosen(pickOne(pool, seed)?.key ?? null)}>
          Another vibe
        </button>
      </div>
    </section>
  );
}

const MOST_ARTISTS = 4;
const discographies = new Map<string, ArtistRecord[] | null>();

/** The artists you have or want two records of or more, with their other studio albums. */
function CompleteSet({collection, wishlist, byKey, onOpen}: WithRecords) {
  const artists = useMemo(() => {
    const count = new Map<string, {artist: string; title: string; records: number}>();
    for (const {artist, title} of [...(collection.records ?? []), ...wishlist.wishes]) {
      const key = normalize(artist);
      const known = count.get(key);
      count.set(key, {artist, title, records: (known?.records ?? 0) + 1});
    }
    return [...count.values()]
      .filter(({records}) => records >= 2)
      .sort((first, second) => second.records - first.records)
      .slice(0, MOST_ARTISTS);
  }, [collection.records, wishlist.wishes]);
  const [, setLoaded] = useState(0);

  useEffect(() => {
    let wanted = true;
    const load = async () => {
      // One after the other: MusicBrainz takes one request a second.
      for (const {artist, title} of artists) {
        if (discographies.has(artist)) continue;
        try {
          discographies.set(artist, await fetchArtist(artist, title));
        } catch {
          discographies.set(artist, null);
        }
        if (wanted) setLoaded(count => count + 1);
      }
    };
    void load();
    return () => {
      wanted = false;
    };
  }, [artists]);

  if (artists.length === 0) return null;
  return (
    <section className="complete-set" aria-labelledby="complete-title">
      <h3 id="complete-title">Complete the set</h3>
      <ul>
        {artists.map(({artist}) => {
          const albums = discographies.get(artist);
          const state = (record: ArtistRecord) =>
            collection.mediumsOf(record.artist, record.title).length > 0
              ? 'owned'
              : wishlist.has(wishKey(record.artist, record.title))
                ? 'wished'
                : 'missing';
          const owned = albums?.filter(record => state(record) === 'owned').length ?? 0;
          const wished = albums?.filter(record => state(record) === 'wished').length ?? 0;
          return (
            <li key={artist} className="set-row">
              <div className="set-name">
                <b>{artist}</b>
                <span className="genre-album-meta">
                  {albums === undefined
                    ? 'Reading their albums…'
                    : albums === null
                      ? 'Their albums did not load'
                      : `${owned} owned, ${wished} wanted, ${albums.length - owned - wished} to go`}
                </span>
              </div>
              <ul className="set-albums">
                {albums?.map(record => {
                  const kind = state(record);
                  const album = byKey.get(wishKey(record.artist, record.title));
                  return (
                    <li key={record.id} className={`is-${kind}`}>
                      <button
                        type="button"
                        title={
                          kind === 'missing'
                            ? `Add ${record.title} to your hunt`
                            : `${record.title}${kind === 'owned' ? ': on your shelf' : ': in your hunt'}`
                        }
                        onClick={() =>
                          kind === 'missing' ? wishlist.toggle(wishOf(record)) : album && onOpen(album.id)
                        }
                      >
                        <Cover src={record.cover} title={record.title} />
                        {kind === 'missing' && (
                          <span className="set-add" aria-hidden="true">
                            +
                          </span>
                        )}
                      </button>
                      <span className="genre-album-meta">
                        {record.title}
                        {record.year && ` · ${record.year}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
