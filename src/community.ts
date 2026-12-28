import {useEffect, useState} from 'react';
import {fetchCommunity} from './api';
import {lastAnswers} from './cache';
import type {Community} from './types';
import {wishKey} from './wishes';

const kept = lastAnswers<Community | null>('community');
/** Discogs asks to wait when it is busy. */
const PAUSE = 20_000;
const TRIES = 3;

/** What Discogs' members think of a record: undefined until it answers, null when nobody voted. */
export function useCommunity(artist: string, title: string) {
  const key = wishKey(artist, title);
  const [, setAnswered] = useState('');
  useEffect(() => {
    if (kept.answers.has(key)) return;
    let wanted = true;
    let timer = 0;
    const ask = async (tries: number) => {
      try {
        kept.answers.set(key, await fetchCommunity(artist, title));
        void kept.save();
      } catch {
        const last = await kept.last(key);
        if (last !== undefined) kept.answers.set(key, last);
        else if (wanted && tries > 1) timer = window.setTimeout(() => void ask(tries - 1), PAUSE);
      }
      if (wanted) setAnswered(key);
    };
    void ask(TRIES);
    return () => {
      wanted = false;
      window.clearTimeout(timer);
    };
  }, [key, artist, title]);
  return kept.answers.get(key);
}

/** 427, 4k, 12k */
export const shortCount = (count: number) => (count < 1000 ? String(count) : `${Math.round(count / 1000)}k`);
