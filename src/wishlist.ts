import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {addWant, fetchWishlist, rateWants, removeWants} from './api';
import {messageOf} from './errors';
import type {Format} from './shops';
import {planFor} from './plan';
import type {Album, BuyPlan, Medium, Wish} from './types';
import {albumWish, changed, finder, finderOf, joined, ORDERS, wishedOn, wishKey, without, type Sent} from './wishes';

const KEY = 'retrospin.wishlist';

interface Stored {
  wishes: Wish[];
  /** Keys of the records added here while the owner was not signed in: they go to Discogs when they are. */
  unsent: string[];
  /** The last changes made on Discogs: its own list shows them half a minute later. */
  sent: Sent[];
  plan?: BuyPlan | null;
}

const LATE = 2 * 60 * 1000;

function load(): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Stored | null;
    if (Array.isArray(stored?.wishes))
      return {wishes: stored.wishes, unsent: stored.unsent ?? [], sent: stored.sent ?? [], plan: stored.plan};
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

export interface Wishlist {
  /** The last one added first. */
  wishes: Wish[];
  has: (key: string) => boolean;
  /** What a record is wished on: nothing when it is not on the list. */
  mediumsOf: (key: string) => Medium[];
  /** Puts a record on the list, or takes it off: for one medium, or as a whole. */
  toggle: (wish: Wish, medium?: Medium) => void;
  /** Says how much a record on the list is wanted, 0 to 5. */
  rate: (wish: Wish, rating: number) => void;
  /** Where to buy the records of the list for the least. */
  plan: BuyPlan | null;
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
        keep({...latest.current, wishes: changed(wishes, sent), unsent: [], sent: [...earlier, sent]});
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
          const text = `Discogs did not ${on ? 'add' : 'remove'} ${wish.title}: ${messageOf(problem)}`;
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
        const {wishes: list, plan} = await fetchWishlist();
        if (cancelled) return;
        setAway(!list);
        if (!list) return;
        const {wishes, unsent} = latest.current;
        const sent = latest.current.sent.filter(({at}) => Date.now() - at < LATE);
        keep({wishes: sent.reduce(changed, list), unsent: [], sent, plan});
        for (const wish of wishes.filter(({key}) => unsent.includes(key))) {
          for (const medium of wishedOn(wish)) send(wish, true, medium);
        }
      } catch (problem) {
        if (cancelled) return;
        setAway(true);
        setError({key: null, text: `Your Discogs wantlist was not read: ${messageOf(problem)}`});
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
  const plan = useMemo(() => planFor(stored.plan ?? null, wishes), [stored.plan, wishes]);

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

  const rate = (wish: Wish, rating: number) => {
    const found = find(wish.key);
    if (!found) return;
    const rated = (list: Wish[]) => list.map(item => (item.key === found.key ? {...item, rating} : item));
    keep({...latest.current, wishes: rated(latest.current.wishes)});
    if (!onDiscogs || !found.pressings?.length) return;
    const ids = found.pressings.map(({id}) => id);
    queue.current = queue.current.then(async () => {
      try {
        await rateWants(ids, rating);
        setError(null);
      } catch (problem) {
        setError({
          key: found.key,
          text: `Discogs did not keep how much you want ${found.title}: ${messageOf(problem)}`,
        });
      }
    });
  };

  return {wishes, has: key => find(key) !== undefined, mediumsOf, toggle, rate, plan, onDiscogs, error};
}
