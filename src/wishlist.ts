import {useEffect, useMemo, useRef, useState} from 'react';
import {changeWishlist, fetchWishlist} from './api';
import {normalize} from './likes';
import type {Album, Wish} from './types';

const KEY = 'retrospin.wishlist';

interface Stored {
  wishes: Wish[];
  /** This is the owner's list as the server has it. False: made or changed here only, so it adds to the server's. */
  synced: boolean;
}

function load(): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Stored | null;
    if (Array.isArray(stored?.wishes)) return stored;
  } catch {
    // Storage blocked or unreadable: an empty list.
  }
  return {wishes: [], synced: false};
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

export interface Wishlist {
  /** The last one added first. */
  wishes: Wish[];
  has: (key: string) => boolean;
  /** Puts a record on the list, or takes it off. */
  toggle: (wish: Wish) => void;
  error: string | null;
}

/** The wishlist: kept in this browser, and for the site's owner on the server too, so every device has it. */
export function useWishlist(owner: boolean): Wishlist {
  const [wishes, setWishes] = useState<Wish[]>(() => load().wishes);
  const [error, setError] = useState<string | null>(null);
  // A change that did not reach the server: the next opening sends the list again.
  const behind = useRef(false);

  useEffect(() => {
    if (!owner) return;
    let cancelled = false;
    const sync = async () => {
      try {
        const local = load();
        let list = await fetchWishlist();
        const known = new Set(list.map(wish => wish.key));
        const added = local.synced ? [] : local.wishes.filter(wish => !known.has(wish.key));
        if (added.length) list = await changeWishlist({add: added});
        if (cancelled) return;
        save({wishes: list, synced: true});
        setWishes(list);
      } catch (problem) {
        if (!cancelled) setError(`Your wishlist did not sync: ${message(problem)}`);
      }
    };
    void sync();
    return () => {
      cancelled = true;
    };
  }, [owner]);

  const keys = new Set(wishes.map(wish => wish.key));
  const toggle = async (wish: Wish) => {
    const on = !keys.has(wish.key);
    const next = on ? [...wishes, wish] : wishes.filter(item => item.key !== wish.key);
    setWishes(next);
    save({wishes: next, synced: owner && !behind.current});
    if (!owner) return;
    try {
      await changeWishlist(on ? {add: [wish]} : {remove: [wish.key]});
      setError(null);
    } catch (problem) {
      behind.current = true;
      save({wishes: next, synced: false});
      setError(`Saved on this device only: ${message(problem)}`);
    }
  };

  const newestFirst = useMemo(() => [...wishes].sort(ORDERS.added.compare), [wishes]);
  return {
    wishes: newestFirst,
    has: key => keys.has(key),
    toggle: wish => void toggle(wish),
    error,
  };
}

const message = (problem: unknown) => (problem instanceof Error ? problem.message : String(problem));
