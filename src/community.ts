import {useEffect, useState} from 'react';
import {fetchCommunity, fetchRatings} from './api';
import {cached, keep, lastAnswers, same} from './cache';
import type {Community, Ratings} from './types';
import {wishKey} from './wishes';

const kept = lastAnswers<Community | null>('community');
/** Discogs asks to wait when it is busy. */
const PAUSE = 20_000;
const TRIES = 3;

let turn: Promise<unknown> = Promise.resolve();

/** Asks once the ones before have their answer: a page of covers at once is more than Discogs takes. */
function inTurn<Value>(ask: () => Promise<Value>) {
  const mine = turn.then(ask);
  turn = mine.catch(() => null);
  return mine;
}

/**
 * What Discogs' members think of a record: undefined until it answers, null when nobody voted. `patient` is for the
 * covers of a page, asked for one after the other.
 */
export function useCommunity(artist: string, title: string, patient = false) {
  const key = wishKey(artist, title);
  const [, setAnswered] = useState('');
  useEffect(() => {
    if (kept.answers.has(key)) return;
    let wanted = true;
    let timer = 0;
    const ask = async (tries: number) => {
      try {
        const read = async () => {
          if (!wanted || kept.answers.has(key)) return;
          kept.answers.set(key, await fetchCommunity(artist, title));
          void kept.save();
        };
        await (patient ? inTurn(read) : read());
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
  }, [key, artist, title, patient]);
  return kept.answers.get(key);
}

/** Every rating read so far, the ones of the last visit at once. Null until they are in, empty when they cannot be. */
export function useRatings() {
  const [ratings, setRatings] = useState<Ratings | null>(null);
  useEffect(() => {
    let wanted = true;
    const load = async () => {
      const known = await cached<Ratings>('ratings');
      if (known && wanted) setRatings(known);
      try {
        const fresh = await fetchRatings();
        if (same(known, fresh)) return;
        void keep('ratings', fresh);
        // With some on screen, the fresh ones wait for the next visit: nothing moves under the finger.
        if (!known && wanted) setRatings(fresh);
      } catch {
        if (!known && wanted) setRatings({});
      }
    };
    void load();
    return () => {
      wanted = false;
    };
  }, []);
  return ratings;
}

/** Votes a rating needs to count for half: 5 stars from 3 people say less than 4.6 from 4,000. */
const ENOUGH = 50;

/** What a record gets on average. */
export function usualRating(ratings: Ratings) {
  const all = Object.values(ratings);
  return all.reduce((sum, [rating]) => sum + rating, 0) / Math.max(1, all.length);
}

/** A rating pulled towards the usual one while few people voted. */
export function trusted([rating, votes]: [number, number], usual: number) {
  return (rating * votes + usual * ENOUGH) / (votes + ENOUGH);
}

/** 427, 4k, 12k */
export const shortCount = (count: number) => (count < 1000 ? String(count) : `${Math.round(count / 1000)}k`);
