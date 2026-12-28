import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {placeRecord} from './api';
import {messageOf} from './errors';
import type {Album, Owned, Wish} from './types';
import {finder, wishKey} from './wishes';

/** A record on its way to the timeline, there, or refused. */
export type Placed = {album?: Album; error?: string};

/** How far a record is, by its wish key: undefined when it was not put on the timeline during this visit. */
export type PlacedOf = (key: string) => Placed | undefined;

const KEY = 'retrospin.placed';

/** Records the timeline has under another name: asked once, not at each visit. */
function loadTwins(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(stored) ? stored.map(String) : [];
  } catch {
    return [];
  }
}

function saveTwin(key: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...loadTwins(), key])]));
  } catch {
    // Storage blocked: it is asked for again at the next visit.
  }
}

/**
 * Puts the owner's Discogs records, owned or wanted, on the timeline when they are not there yet. `ready` once the
 * timeline is fully read and the visitor is the owner. One refused is tried again at the next visit.
 */
export function usePlacing(
  ready: boolean,
  allAlbums: Album[],
  records: Owned[] | null,
  wishes: Wish[],
  onPublished: (album: Album) => void,
): PlacedOf {
  const [placed, setPlaced] = useState<ReadonlyMap<string, Placed>>(new Map());
  const asked = useRef<Set<string> | null>(null);
  /** One after the other: MusicBrainz, asked for the country, takes one request a second. */
  const queue = useRef(Promise.resolve());

  const missing = useMemo(() => {
    if (!ready) return [];
    const find = finder(allAlbums, album => wishKey(album.artist, album.title));
    return [...(records ?? []), ...wishes].flatMap(record => {
      const [pressing] = ('copies' in record ? record.copies : (record as Wish).pressings) ?? [];
      return pressing && !find(record.key) ? [{key: record.key, id: pressing.id}] : [];
    });
  }, [ready, allAlbums, records, wishes]);

  useEffect(() => {
    asked.current ??= new Set(loadTwins());
    for (const {key, id} of missing) {
      if (asked.current.has(key)) continue;
      asked.current.add(key);
      const mark = (state: Placed) => setPlaced(current => new Map(current).set(key, state));
      queue.current = queue.current.then(async () => {
        mark({});
        try {
          const album = await placeRecord(id);
          mark({album});
          onPublished(album);
          if (wishKey(album.artist, album.title) !== key) saveTwin(key);
        } catch (problem) {
          mark({error: messageOf(problem)});
        }
      });
    }
  }, [missing, onPublished]);

  const find = useMemo(() => finder([...placed], ([key]) => key), [placed]);
  return useCallback((key: string) => find(key)?.[1], [find]);
}
