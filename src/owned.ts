import {useCallback, useEffect, useMemo, useState} from 'react';
import {fetchOwned} from './api';
import {artistKeys} from './similar';
import {normalize} from './likes';
import type {Medium, Owned} from './types';

const KEY = 'retrospin.owned';
const NAMES: Record<Medium, string> = {vinyl: 'vinyl', cd: 'CD', other: 'another format'};

export const mediumNames = (mediums: Medium[]) => mediums.map(medium => NAMES[medium]).join(' and ');

export interface Collection {
  /** Every record owned. Null while Discogs is not connected. */
  records: Owned[] | null;
  /** The formats a record is owned on, none when it is not. */
  mediumsOf: (artist: string, title: string) => Medium[];
  /** The same in words ("vinyl", "vinyl and CD"), or null when it is not owned. */
  ownedOn: (artist: string, title: string) => string | null;
  refresh: () => void;
  reading: boolean;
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

/** The owner's Discogs collection: the one from the last visit at once, then the fresh one. */
export function useCollection(owner: boolean): Collection {
  const [records, setRecords] = useState<Owned[] | null>(load);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = useCallback(async (again: boolean) => {
    setReading(true);
    try {
      const fresh = await fetchOwned(again);
      setRecords(fresh);
      save(fresh);
      setError(null);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setReading(false);
    }
  }, []);

  useEffect(() => {
    // The state changes once the owner is known, not while the page renders.
    // oxlint-disable-next-line react/set-state-in-effect
    if (owner) void read(false);
  }, [owner, read]);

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

  return {records, mediumsOf, ownedOn, refresh: () => void read(true), reading, error};
}
