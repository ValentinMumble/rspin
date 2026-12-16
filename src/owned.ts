import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {fetchOwned} from './api';
import {same} from './cache';
import {messageOf} from './errors';
import {artistKeys} from './similar';
import {normalize} from './likes';
import type {Medium, Owned} from './types';

const KEY = 'retrospin.owned';
const NAMES: Record<Medium, string> = {vinyl: 'vinyl', cd: 'CD', other: 'another format'};

/** Discogs' lists can be half a minute late: a read that finds nothing new is done once more after this. */
const LOOK_AGAIN = 60_000;

export const mediumNames = (mediums: Medium[]) => mediums.map(medium => NAMES[medium]).join(' and ');

export interface Collection {
  /** Every record owned. Null while Discogs is not connected. */
  records: Owned[] | null;
  /** The formats a record is owned on, none when it is not. */
  mediumsOf: (artist: string, title: string) => Medium[];
  /** The same in words ("vinyl", "vinyl and CD"), or null when it is not owned. */
  ownedOn: (artist: string, title: string) => string | null;
  /** Reads Discogs now, and again a little later when it has nothing new yet. */
  refresh: () => void;
  reading: boolean;
  /** What the last `refresh` found. */
  news: string | null;
  error: string | null;
}

function load(): Owned[] | null {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return Array.isArray(stored) ? (stored as Owned[]) : null;
  } catch {
    return null;
  }
}

function save(records: Owned[] | null) {
  try {
    if (records) localStorage.setItem(KEY, JSON.stringify(records));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the collection is asked for again at the next visit.
  }
}

/** The records that are new, or owned on one more format. */
function newsOf(known: Owned[], fresh: Owned[]) {
  const mediums = new Map(known.map(record => [record.key, record.mediums.length]));
  const titles = fresh.filter(({key, mediums: now}) => now.length > (mediums.get(key) ?? -1)).map(({title}) => title);
  if (titles.length === 0) return 'Up to date.';
  return titles.length > 3 ? `${titles.length} new records.` : `New: ${titles.join(', ')}.`;
}

/** The owner's Discogs collection: the one from the last visit at once, then the fresh one. */
export function useCollection(owner: boolean): Collection {
  const [records, setRecords] = useState<Owned[] | null>(load);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [news, setNews] = useState<string | null>(null);
  const lastClick = useRef(0);

  const read = useCallback(async (again: boolean) => {
    setReading(true);
    try {
      const fresh = await fetchOwned(again);
      setRecords(fresh);
      save(fresh);
      setError(null);
      return fresh;
    } catch (problem) {
      setError(messageOf(problem));
      return null;
    } finally {
      setReading(false);
    }
  }, []);

  useEffect(() => {
    // The state changes once the owner is known, not while the page renders.
    // oxlint-disable-next-line react/set-state-in-effect
    if (owner) void read(false);
  }, [owner, read]);

  const refresh = async () => {
    const known = records ?? [];
    const click = (lastClick.current += 1);
    setNews(null);
    for (const last of [false, true]) {
      const fresh = await read(true);
      if (!fresh || click !== lastClick.current) return;
      if (!same(known, fresh)) {
        setNews(newsOf(known, fresh));
        return;
      }
      setNews(last ? 'Nothing new on Discogs.' : 'Nothing new yet: this looks again in a minute.');
      if (last) return;
      await new Promise(resolve => window.setTimeout(resolve, LOOK_AGAIN));
      if (click !== lastClick.current) return;
    }
  };

  const index = useMemo(() => {
    const byKey = new Map<string, Set<Medium>>();
    for (const {artist, title, mediums} of records ?? []) {
      for (const name of artistKeys(artist)) {
        const key = `${name}|${normalize(title)}`;
        byKey.set(key, new Set([...(byKey.get(key) ?? []), ...mediums]));
      }
    }
    return byKey;
  }, [records]);

  const mediumsOf = useCallback(
    (artist: string, title: string): Medium[] => {
      const name = normalize(title);
      const found = [...artistKeys(artist)].map(key => index.get(`${key}|${name}`)).find(Boolean);
      if (!found) return [];
      return found.size ? [...found] : ['other'];
    },
    [index],
  );
  const ownedOn = useCallback(
    (artist: string, title: string) => mediumNames(mediumsOf(artist, title)) || null,
    [mediumsOf],
  );

  return {records, mediumsOf, ownedOn, refresh: () => void refresh(), reading, news, error};
}
