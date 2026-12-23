import {useEffect, useState} from 'react';
import {searchAlbums, type SearchResult} from './api';
import {normalize} from './likes';
import {readStored, writeStored} from './stored';
import type {Owned} from './types';

/** How long a record stays in front before its large cover loads: flicking past asks for nothing. */
const RESTS = 400;
const KEY = 'retrospin.found-covers';

/** Spotify names a picture's size in its address. The largest, up to 2,000 px, is one its API does not list. */
const sized = (size: string) => (cover: string) => cover.replace(/ab67616d0000(1e02|b273|4851)/, `ab67616d0000${size}`);
/** 300 px. */
export const smallCover = sized('1e02');
/** 640 px. */
export const mediumCover = sized('b273');
const fullCover = sized('82c1');

/** Only Spotify's covers come larger: a photo from Discogs has one size. */
export function largestCover(cover: string | null) {
  const largest = cover && fullCover(cover);
  return largest === cover ? null : largest;
}

const compact = (name: string) => normalize(name).replace(/ /g, '');

/** The cover of the album with this very title, by this artist or one of them. */
export function coverAmong(results: SearchResult[], {artist, title}: Pick<Owned, 'artist' | 'title'>) {
  const artists = new Set([artist, ...artist.split(' & ')].map(compact));
  const found = results.find(
    result =>
      compact(result.title) === compact(title) &&
      [result.artist, ...result.artist.split(', ')].some(name => artists.has(compact(name))),
  );
  return found?.cover ?? null;
}

/** Spotify's covers for the records off the timeline, by record. Null when Spotify does not have it. */
type Found = Record<string, string | null>;

export function readFound(): Found {
  try {
    return (JSON.parse(readStored(KEY) ?? '{}') as Found | null) ?? {};
  } catch {
    return {};
  }
}

/**
 * The covers of a shelf, in their largest version for the record in front once it rests there. A record off the
 * timeline has a photo from Discogs, 600 px at most: Spotify is asked for its cover, once per record.
 */
export function useCovers(front: Owned | undefined, onTimeline: string | null | undefined) {
  const [found, setFound] = useState(readFound);
  const [rested, setRested] = useState<string | null>(null);
  const key = front?.key;

  useEffect(() => {
    if (!front) return;
    const timer = setTimeout(async () => {
      setRested(front.key);
      if (onTimeline || front.key in readFound()) return;
      try {
        const results = await searchAlbums(`${front.artist} ${front.title}`.slice(0, 100));
        const next = {...readFound(), [front.key]: coverAmong(results, front)};
        writeStored(KEY, JSON.stringify(next));
        setFound(next);
      } catch {
        // The photo from Discogs stays, and the next visit asks again.
      }
    }, RESTS);
    return () => clearTimeout(timer);
    // The record in front is a new object each time the shelf is read: its key says when it changes.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key, onTimeline]);

  return {found, rested: rested !== null && rested === key};
}
