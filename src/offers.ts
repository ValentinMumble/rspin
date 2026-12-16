import {useEffect, useState} from 'react';
import {fetchOffer} from './api';
import type {Format} from './shops';
import type {Offer} from './types';

const KEY = 'retrospin.offers';
/** How long a price is shown before it is asked for again. */
const FRESH = 12 * 60 * 60 * 1000;

type Kept = Record<string, {offer: Offer | null; at: number}>;

/** The prices of the last visits. */
function load(): Kept {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Kept;
    return Object.fromEntries(Object.entries(kept).filter(([, {at}]) => Date.now() - at < FRESH));
  } catch {
    return {};
  }
}

const kept = load();
const known = new Map(Object.entries(kept).map(([key, {offer}]) => [key, offer]));

function keep(key: string, offer: Offer | null) {
  known.set(key, offer);
  kept[key] = {offer, at: Date.now()};
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // Storage blocked: the prices last for the visit.
  }
}

/** Discogs takes 60 requests a minute and a price needs 4: two records at a time, and a pause when it is busy. */
const AT_ONCE = 2;
const PAUSE = 20_000;
const waiting: {key: string; ask: () => Promise<void>; wanted: () => boolean}[] = [];
let running = 0;
let pausedUntil = 0;

function next() {
  while (running < AT_ONCE && waiting.length > 0) {
    const pause = pausedUntil - Date.now();
    if (pause > 0) {
      window.setTimeout(next, pause);
      return;
    }
    const {ask, wanted} = waiting.shift()!;
    if (!wanted()) continue;
    running += 1;
    void run(ask);
  }
}

async function run(ask: () => Promise<void>) {
  try {
    await ask();
  } finally {
    running -= 1;
    next();
  }
}

/** The cheapest used copy on Discogs: undefined until it answers, null when there is none. */
export function useOffer(artist: string, title: string, format: Format) {
  const key = [artist, title, format].join('\n');
  const [, setAnswered] = useState('');
  useEffect(() => {
    if (known.has(key)) return;
    let wanted = true;
    let tries = 0;
    const ask = async () => {
      try {
        if (!known.has(key)) keep(key, await fetchOffer(artist, title, format));
        if (wanted) setAnswered(key);
      } catch {
        tries += 1;
        pausedUntil = Date.now() + PAUSE;
        if (tries < 3) waiting.push({key, ask, wanted: () => wanted});
      }
    };
    waiting.push({key, ask, wanted: () => wanted});
    next();
    return () => {
      wanted = false;
    };
  }, [key, artist, title, format]);
  return known.get(key);
}
