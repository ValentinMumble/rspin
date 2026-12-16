import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {addWant, fetchWishlist, removeWants} from './api';
import {normalize} from './likes';
import type {Format} from './shops';
import type {Album, Medium, Wish} from './types';

const KEY = 'retrospin.wishlist';

interface Stored {
  wishes: Wish[];
  /** Keys of the records added here while the owner was not signed in: they go to Discogs when they are. */
  unsent: string[];
  /** The last changes made on Discogs: its own list shows them half a minute later. */
  sent: Sent[];
}

interface Sent {
  at: number;
  on: boolean;
  /** With the pressings that were added or removed. */
  wish: Wish;
}

const LATE = 2 * 60 * 1000;

function load(): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Stored | null;
    if (Array.isArray(stored?.wishes))
      return {wishes: stored.wishes, unsent: stored.unsent ?? [], sent: stored.sent ?? []};
  } catch {
    // Storage blocked or unreadable: an empty list.
  }
  return {wishes: [], unsent: [], sent: []};
}

function save(stored: Stored) {
  try {
    localStorage.setItem(KEY, JSON.stringify(stored));
  } catch {
    // Storage blocked: the list lasts for the visit.
  }
}

/** One wish per record, whatever the edition. */
export const wishKey = (artist: string, title: string) => `${normalize(artist)}|${normalize(title)}`;

export function wishOf(record: {artist: string; title: string; year: number | null; cover: string | null}): Wish {
  const {artist, title, year, cover} = record;
  return {key: wishKey(artist, title), artist, title, year, cover, addedAt: new Date().toISOString()};
}

export const albumWish = (album: Album) =>
  wishOf({artist: album.artist, title: album.title, year: album.year, cover: album.spotify?.coverSmall ?? null});

interface Sortable {
  artist: string;
  title: string;
  year: number | null;
  addedAt: string | null;
}

interface Sorting {
  label: string;
  compare: (first: Sortable, second: Sortable) => number;
  /** The heading a record goes under in this order. */
  section: (record: Sortable) => string;
}

export type Order = 'added' | 'released' | 'name' | 'artist';

/** Ways to sort the wishlist and the collection. Records with no known day or year come last. */
export const ORDERS: Record<Order, Sorting> = {
  added: {
    label: 'Date added',
    compare: (first, second) => (second.addedAt ?? '').localeCompare(first.addedAt ?? ''),
    section: record => (record.addedAt ? dayName(new Date(record.addedAt)) : 'No date'),
  },
  released: {
    label: 'Released',
    compare: (first, second) => (first.year ?? Infinity) - (second.year ?? Infinity) || 0,
    section: record => (record.year ? `${record.year - (record.year % 10)}s` : 'No year'),
  },
  name: {
    label: 'Name',
    compare: (first, second) => byName(first.title, second.title),
    section: record => initial(record.title),
  },
  artist: {
    label: 'Artist',
    compare: (first, second) =>
      byName(first.artist, second.artist) || (first.year ?? Infinity) - (second.year ?? Infinity) || 0,
    section: record => record.artist,
  },
};

/** As on a record shelf: "The Velvet Underground" goes under V. */
const byName = (first: string, second: string) =>
  (normalize(first) || first).localeCompare(normalize(second) || second, undefined, {numeric: true});

export function initial(name: string) {
  const letter = (normalize(name) || name).charAt(0).toUpperCase();
  return /\d/.test(letter) ? '0-9' : letter;
}

/** "Today", "Yesterday", "Last 7 days", then the month. */
function dayName(date: Date) {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  if (date >= midnight) return 'Today';
  const daysAgo = Math.ceil((midnight.getTime() - date.getTime()) / (24 * 60 * 60 * 1000));
  if (daysAgo === 1) return 'Yesterday';
  if (daysAgo < 7) return 'Last 7 days';
  return date.toLocaleDateString('en-GB', {month: 'long', year: 'numeric'});
}

/** "The Stooges" made what "Iggy and the Stooges" did: Discogs may credit a record a little differently. */
const sameArtist = (first: string, second: string) =>
  ` ${first} `.includes(` ${second} `) || ` ${second} `.includes(` ${first} `);

/** Finds a record by its key, by title then by artist. */
function finder<T>(records: T[], keyOf: (record: T) => string) {
  const byTitle = new Map<string, {artist: string; record: T}[]>();
  for (const record of records) {
    const [artist, title] = keyOf(record).split('|');
    byTitle.set(title, [...(byTitle.get(title) ?? []), {artist, record}]);
  }
  return (key: string) => {
    const [artist, title] = key.split('|');
    const found = byTitle.get(title) ?? [];
    return (found.find(item => item.artist === artist) ?? found.find(item => sameArtist(item.artist, artist)))?.record;
  };
}

const finderOf = (wishes: Wish[]) => finder(wishes, wish => wish.key);

/** What a record is wished on. */
export function wishedOn({pressings = [], mediums = []}: Wish): Medium[] {
  const on = new Set([...pressings.map(({medium}) => medium), ...mediums]);
  return on.size ? [...on] : ['vinyl', 'cd'];
}

/** A record already wished for, wished on something more. */
const joined = (known: Wish | undefined, added: Wish): Wish =>
  known
    ? {
        ...known,
        mediums: [...new Set([...(known.mediums ?? []), ...(added.mediums ?? [])])],
        pressings: [...(known.pressings ?? []), ...(added.pressings ?? [])],
      }
    : added;

/** A record no longer wished on this, or at all with no medium. Null when nothing is left. */
function without(wish: Wish, medium: Medium | null): Wish | null {
  const mediums = wishedOn(wish).filter(one => medium !== null && one !== medium);
  return mediums.length ? {...wish, mediums, pressings: wish.pressings?.filter(one => one.medium !== medium)} : null;
}

/** Discogs' list after one change. */
function changed(wishes: Wish[], {on, wish}: Sent): Wish[] {
  const ids = new Set(wish.pressings?.map(({id}) => id));
  const left = wishes
    .map(item => ({...item, pressings: item.pressings?.filter(({id}) => !ids.has(id))}))
    .filter(item => item.pressings?.length !== 0);
  if (!on) return left;
  const known = finderOf(left)(wish.key);
  return [...left.filter(item => item !== known), joined(known, wish)];
}

export interface Wishlist {
  /** The last one added first. */
  wishes: Wish[];
  has: (key: string) => boolean;
  /** What a record is wished on: nothing when it is not on the list. */
  mediumsOf: (key: string) => Medium[];
  /** Puts a record on the list, or takes it off: for one medium, or as a whole. */
  toggle: (wish: Wish, medium?: Medium) => void;
  /** This is the owner's Discogs wantlist. */
  onDiscogs: boolean;
  /** What went wrong, and with which record. */
  error: {key: string | null; text: string} | null;
}

/**
 * The wishlist. The owner's is their Discogs wantlist, with a copy here to open on. Visitors keep theirs in their
 * browser. A record is added on `format`, the one the shops are searched for, unless it is said otherwise.
 */
export function useWishlist(owner: boolean, allAlbums: Album[], format: Format): Wishlist {
  const [stored, setStored] = useState<Stored>(load);
  const latest = useRef(stored);
  /** Discogs does not answer, or is not connected: changes stay here, and go there at the next visit. */
  const [away, setAway] = useState(false);
  const onDiscogs = owner && !away;
  /** Changes on their way to Discogs: shown at once, and undone if it refuses them. */
  const [changes, setChanges] = useState<{wish: Wish; on: boolean; medium: Medium | null}[]>([]);
  const queue = useRef(Promise.resolve());
  const [error, setError] = useState<Wishlist['error']>(null);

  const keep = useCallback((next: Stored) => {
    latest.current = next;
    setStored(next);
    save(next);
  }, []);

  /** One change after the other: Discogs takes 60 requests a minute. */
  const send = useCallback(
    (wish: Wish, on: boolean, medium: Medium | null) => {
      const change = {wish, on, medium};
      setChanges(current => [...current, change]);
      const done = (pressings: Wish['pressings'], added = wish) => {
        const sent = {at: Date.now(), on, wish: {...added, pressings}};
        const {wishes, sent: earlier} = latest.current;
        keep({wishes: changed(wishes, sent), unsent: [], sent: [...earlier, sent]});
      };
      const run = async () => {
        try {
          const found = finderOf(latest.current.wishes)(wish.key);
          if (on && (!found || (medium && !wishedOn(found).includes(medium)))) {
            const added = await addWant(wish, medium);
            done(added.pressings, added);
          } else if (!on) {
            const gone = [...(wish.pressings ?? []), ...(found?.pressings ?? [])].filter(
              pressing => medium === null || pressing.medium === medium,
            );
            await removeWants([...new Set(gone.map(({id}) => id))]);
            done(gone);
          }
          setError(null);
        } catch (problem) {
          const text = `Discogs did not ${on ? 'add' : 'remove'} ${wish.title}: ${message(problem)}`;
          setError({key: wish.key, text});
        } finally {
          setChanges(current => current.filter(item => item !== change));
        }
      };
      queue.current = queue.current.then(run);
    },
    [keep],
  );

  useEffect(() => {
    if (!owner) return;
    let cancelled = false;
    const readList = async () => {
      try {
        const list = await fetchWishlist();
        if (cancelled) return;
        setAway(!list);
        if (!list) return;
        const {wishes, unsent} = latest.current;
        const sent = latest.current.sent.filter(({at}) => Date.now() - at < LATE);
        keep({wishes: sent.reduce(changed, list), unsent: [], sent});
        for (const wish of wishes.filter(({key}) => unsent.includes(key))) {
          for (const medium of wishedOn(wish)) send(wish, true, medium);
        }
      } catch (problem) {
        if (cancelled) return;
        setAway(true);
        setError({key: null, text: `Your Discogs wantlist was not read: ${message(problem)}`});
      }
    };
    // First in the queue: a star tapped meanwhile waits for it.
    queue.current = queue.current.then(readList);
    return () => {
      cancelled = true;
    };
  }, [owner, keep, send]);

  const findAlbum = useMemo(() => finder(allAlbums, album => wishKey(album.artist, album.title)), [allAlbums]);
  const wishes = useMemo(() => {
    const listed = new Map<string, Wish>();
    for (const wish of stored.wishes) {
      const album = findAlbum(wish.key);
      // Discogs gives the pressing's year and picture: the timeline's are the record's own.
      const named = album ? {...wish, ...albumWish(album), addedAt: wish.addedAt} : wish;
      listed.set(named.key, joined(listed.get(named.key), named));
    }
    for (const {wish, on, medium} of changes) {
      const known = finderOf([...listed.values()])(wish.key);
      const next = on
        ? joined(known, {...wish, mediums: medium ? [medium] : [], pressings: []})
        : known && without(known, medium);
      if (next) listed.set(next.key, next);
      else if (known) listed.delete(known.key);
    }
    return [...listed.values()].sort(ORDERS.added.compare);
  }, [stored.wishes, changes, findAlbum]);
  const find = useMemo(() => finderOf(wishes), [wishes]);

  const mediumsOf = (key: string) => {
    const found = find(key);
    return found ? wishedOn(found) : [];
  };
  const toggle = (wish: Wish, medium?: Medium) => {
    const found = find(wish.key);
    const on = medium ? !mediumsOf(wish.key).includes(medium) : !found;
    const target = medium ?? (on && format !== 'any' ? format : null);
    if (onDiscogs) {
      send(found ?? wish, on, target);
      return;
    }
    const next = on ? joined(found, {...wish, mediums: target ? [target] : []}) : found && without(found, target);
    const {key} = found ?? wish;
    const others = stored.wishes.filter(item => item.key !== key);
    const unsent = stored.unsent.filter(item => item !== key);
    keep({...stored, wishes: next ? [...others, next] : others, unsent: next ? [...unsent, key] : unsent});
  };

  return {wishes, has: key => find(key) !== undefined, mediumsOf, toggle, onDiscogs, error};
}

const message = (problem: unknown) => (problem instanceof Error ? problem.message : String(problem));
