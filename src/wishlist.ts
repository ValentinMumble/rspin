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

  const newestFirst = useMemo(
    () => [...wishes].sort((first, second) => second.addedAt.localeCompare(first.addedAt)),
    [wishes],
  );
  return {
    wishes: newestFirst,
    has: key => keys.has(key),
    toggle: wish => void toggle(wish),
    error,
  };
}

const message = (problem: unknown) => (problem instanceof Error ? problem.message : String(problem));
