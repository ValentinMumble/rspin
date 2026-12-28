import {useEffect, useMemo, useState} from 'react';
import {fetchSimilarArtists, fetchTopAlbum, type SimilarArtist, type TopAlbum} from './api';
import {messageOf} from './errors';
import {normalize} from './likes';
import {lastAnswers} from './cache';
import {trusted, usualRating} from './community';
import type {Album, Ratings} from './types';
import {ORDERS, wishKey} from './wishes';

// Answers stay for the visit, so coming back to a record or a genre shows its similar ones at once. With no
// connection, those of the last visits are used.
const similarAnswers = lastAnswers<SimilarArtist[]>('similar');
const topAnswers = lastAnswers<TopAlbum | null>('top-albums');
/** Artists asked for in one request (the server takes 60). */
const BATCH = 40;

/** Names an album answers to: "The Velvet Underground & Nico" also counts for each of its two artists. */
export function artistKeys(artist: string) {
  const keys = new Set([normalize(artist)]);
  if (artist.includes(' & ')) for (const part of artist.split(' & ')) keys.add(normalize(part));
  return keys;
}

export function albumsByArtist(albums: Album[]) {
  const index = new Map<string, Album[]>();
  for (const album of albums) {
    for (const key of artistKeys(album.artist)) index.set(key, [...(index.get(key) ?? []), album]);
  }
  return index;
}

export async function loadSimilar(artists: string[]) {
  const missing = [...new Set(artists)].filter(artist => !similarAnswers.answers.has(artist));
  const batches = Array.from({length: Math.ceil(missing.length / BATCH)}, (_, index) =>
    missing.slice(index * BATCH, (index + 1) * BATCH),
  );
  const known = new Map(similarAnswers.answers);
  try {
    for (const answer of await Promise.all(batches.map(fetchSimilarArtists))) {
      for (const [artist, similar] of Object.entries(answer)) {
        similarAnswers.answers.set(artist, similar);
        known.set(artist, similar);
      }
    }
    if (missing.length > 0) void similarAnswers.save();
  } catch (problem) {
    for (const artist of missing) {
      const last = await similarAnswers.last(artist);
      if (last) known.set(artist, last);
    }
    if (!artists.some(artist => known.has(artist))) throw problem;
  }
  return new Map(artists.map(artist => [artist, known.get(artist) ?? []]));
}

export async function loadTopAlbum(artist: string, near: string[]) {
  const known = topAnswers.answers.get(artist);
  if (known !== undefined) return known;
  try {
    const album = await fetchTopAlbum(artist, near);
    topAnswers.answers.set(artist, album);
    void topAnswers.save();
    return album;
  } catch {
    return (await topAnswers.last(artist)) ?? null;
  }
}

const never = () => false;

/** Runs the work for each item, a few at a time: one burst of requests and Deezer asks to wait. */
async function inTurns<T>(items: T[], work: (item: T) => Promise<void>) {
  const queue = [...items];
  const worker = async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
  };
  await Promise.all(Array.from({length: 4}, worker));
}

/** A record suggestions start from: a wish, or an album of a genre. */
export interface Seed {
  key: string;
  artist: string;
  year: number | null;
  /** Its stars, when it has some. */
  rating?: number;
}

/** What a record's similar artists count for: half as much again when it has 5 stars. */
const weightOf = ({rating = 0}: Seed) => (rating === 5 ? 1.5 : 1);

export interface Suggestion {
  key: string;
  artist: string;
  title: string;
  year: number | null;
  cover: string | null;
  /** The album on the timeline, or null when it is not there yet. */
  album: Album | null;
  /** From 0 to 1: how well it goes with the seeds, next to the other suggestions. */
  score: number;
  /** The seeds it sounds like, the closest first. */
  from: string[];
}

interface Ranked {
  key: string;
  name: string;
  score: number;
  from: string[];
}

/** Artists similar to the seeds' artists, those close to several of them first. */
export function rankArtists(seeds: Seed[], similar: ReadonlyMap<string, SimilarArtist[]>): Ranked[] {
  const own = new Set(seeds.flatMap(seed => [...artistKeys(seed.artist)]));
  const found = new Map<string, {name: string; score: number; from: Map<string, number>}>();
  // Several records by one artist count once, or that artist would pick everything.
  const artists = new Map<string, Seed[]>();
  for (const seed of seeds) artists.set(seed.artist, [...(artists.get(seed.artist) ?? []), seed]);
  for (const [artist, records] of artists) {
    const weight = Math.max(...records.map(weightOf));
    for (const {name, match} of similar.get(artist) ?? []) {
      const key = normalize(name);
      if (own.has(key)) continue;
      const entry = found.get(key) ?? {name, score: 0, from: new Map<string, number>()};
      entry.score += match * weight;
      for (const record of records) entry.from.set(record.key, match);
      found.set(key, entry);
    }
  }
  return [...found.entries()]
    .map(([key, {name, score, from}]) => ({
      key,
      name,
      score,
      from: [...from.entries()].sort((first, second) => second[1] - first[1]).map(([seedKey]) => seedKey),
    }))
    .sort((first, second) => second.score - first.score);
}

/** Suggestions with the wish that brings them, or null for the ones no row is about. */
export interface Because {
  because: string | null;
  records: Suggestion[];
}

/** The wishes a suggestion can be put under: the ones it sounds like most. */
const closest = ({from}: Suggestion) => from.slice(0, 3);

/**
 * Suggestions in rows, each under a wish that brings at least `least` of them. Only the timeline's records choose the
 * rows: the others come in later, and join them at the end without moving anything.
 */
export function becauseOf(suggestions: Suggestion[], most = 5, least = 3): Because[] {
  const rows: {because: string; records: Suggestion[]}[] = [];
  let left = suggestions.filter(({album}) => album !== null);
  while (rows.length < most) {
    const under = new Map<string, Suggestion[]>();
    for (const item of left) for (const seed of closest(item)) under.set(seed, [...(under.get(seed) ?? []), item]);
    const [largest] = [...under].sort((first, second) => second[1].length - first[1].length);
    if (!largest || largest[1].length < least) break;
    const [because, records] = largest;
    rows.push({because, records});
    left = left.filter(item => !records.includes(item));
  }
  for (const item of suggestions.filter(({album}) => album === null)) {
    const row = rows.find(({because}) => closest(item).includes(because));
    if (row) row.records.push(item);
    else left.push(item);
  }
  return left.length ? [...rows, {because: null, records: left}] : rows;
}

/** Ways to sort each row of Discover. */
export const ROW_ORDERS = {
  suggested: {label: 'Suggested'},
  rating: {label: 'Best rated'},
  released: {label: ORDERS.released.label},
};
export type RowOrder = keyof typeof ROW_ORDERS;

/** A row in another order than its own. Records with no rating or year come last. */
export function sortRow<Item extends {artist: string; title: string; year: number | null}>(
  records: Item[],
  order: RowOrder,
  ratings: Ratings | null,
): Item[] {
  if (order === 'suggested') return records;
  if (order === 'released') {
    return records.toSorted((first, second) => (first.year ?? Infinity) - (second.year ?? Infinity) || 0);
  }
  const usual = usualRating(ratings ?? {});
  const score = ({artist, title}: Item) => {
    const rating = ratings?.[wishKey(artist, title)];
    return rating ? trusted(rating, usual) : 0;
  };
  return records.toSorted((first, second) => score(second) - score(first));
}

/** What the closest artists add to a rating. By rating alone, the row is the classics everybody likes. */
const CLOSE = 0.3;

/** The best rated albums of the timeline that go with the seeds, one per artist: by the seeds' artists, or similar ones. */
export function bestRated(
  seeds: Seed[],
  similar: ReadonlyMap<string, SimilarArtist[]>,
  allAlbums: Album[],
  ratings: Ratings,
  skip: (artist: string, title: string) => boolean,
  most: number,
): Album[] {
  const ranked = rankArtists(seeds, similar);
  /** From 0 to 1, by artist: the seeds' own are the closest. */
  const closeness = new Map(ranked.map(({key, score}) => [key, score / ranked[0].score]));
  for (const seed of seeds) for (const key of artistKeys(seed.artist)) closeness.set(key, 1);
  const usual = usualRating(ratings);
  const rated = allAlbums.flatMap(album => {
    const rating = ratings[wishKey(album.artist, album.title)];
    const close = Math.max(...[...artistKeys(album.artist)].map(key => closeness.get(key) ?? -1));
    if (!rating || close < 0 || skip(album.artist, album.title)) return [];
    return [{album, score: trusted(rating, usual) + close * CLOSE}];
  });
  const seen = new Set<string>();
  return rated
    .sort((first, second) => second.score - first.score)
    .filter(({album}) => {
      const artist = normalize(album.artist);
      return !seen.has(artist) && seen.add(artist);
    })
    .slice(0, most)
    .map(({album}) => album);
}

/**
 * Records that go with the seeds: `known` from the timeline and `missing` that are not on it (the best-liked album of
 * each similar artist). Null until the first ones are in; the missing ones follow.
 */
export function useSuggestions(
  seeds: Seed[],
  allAlbums: Album[],
  sizes: {known: number; missing: number},
  /** Records not worth suggesting: the ones already owned or wanted. */
  skip: (artist: string, title: string) => boolean = never,
) {
  const seedsId = seeds.map(seed => seed.key).join('\n');
  const [answer, setAnswer] = useState<{id: string; similar: ReadonlyMap<string, SimilarArtist[]>} | null>(null);
  const [tops, setTops] = useState<{id: string; albums: ReadonlyMap<string, TopAlbum>} | null>(null);
  const [failure, setFailure] = useState<{id: string; error: string} | null>(null);
  const byArtist = useMemo(() => albumsByArtist(allAlbums), [allAlbums]);

  useEffect(() => {
    if (seeds.length === 0) return;
    let cancelled = false;
    const load = async () => {
      try {
        const similar = await loadSimilar(seeds.map(seed => seed.artist));
        if (cancelled) return;
        setAnswer({id: seedsId, similar});
        const nameOf = new Map(seeds.map(seed => [seed.key, seed.artist]));
        const artists = rankArtists(seeds, similar)
          .filter(artist => !byArtist.has(artist.key))
          .slice(0, sizes.missing === 0 ? 0 : sizes.missing + 4);
        const albums = new Map<string, TopAlbum>();
        await inTurns(artists, async artist => {
          if (cancelled) return;
          const near = artist.from.slice(0, 3).map(key => nameOf.get(key) ?? '');
          const album = await loadTopAlbum(artist.name, near.filter(Boolean));
          if (album) albums.set(artist.key, album);
        });
        if (!cancelled) setTops({id: seedsId, albums});
      } catch (problem) {
        if (!cancelled) setFailure({id: seedsId, error: messageOf(problem)});
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
    // The seeds are told apart by their keys: a new array of the same records changes nothing.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [seedsId, byArtist, sizes.missing]);

  const suggestions = useMemo(() => {
    if (seeds.length === 0) return [];
    if (answer?.id !== seedsId) return null;
    const ranked = rankArtists(seeds, answer.similar);
    const best = ranked[0]?.score ?? 1;
    const seedKeys = new Set(seeds.map(seed => seed.key));
    const yearOf = new Map(seeds.map(seed => [seed.key, seed.year]));
    const known: Suggestion[] = [];
    const missing: Suggestion[] = [];
    for (const {key, score, from} of ranked) {
      const records = byArtist.get(key);
      const shared = {score: score / best, from};
      if (records && known.length < sizes.known) {
        // That artist's record closest in time to the seed it sounds like most.
        const year = yearOf.get(from[0]) ?? records[0].year;
        const album = [...records]
          .filter(item => !seedKeys.has(wishKey(item.artist, item.title)) && !skip(item.artist, item.title))
          .sort((first, second) => Math.abs(first.year - year) - Math.abs(second.year - year))[0];
        if (album && !known.some(item => item.album === album)) {
          const {artist, title} = album;
          const cover = album.spotify?.coverSmall ?? null;
          known.push({key: wishKey(artist, title), artist, title, year: album.year, cover, album, ...shared});
        }
      }
      const top = !records && tops?.id === seedsId ? tops.albums.get(key) : undefined;
      if (top && missing.length < sizes.missing && !skip(top.artist, top.title)) {
        const {artist, title, image} = top;
        missing.push({key: wishKey(artist, title), artist, title, year: null, cover: image, album: null, ...shared});
      }
    }
    return [...known, ...missing].sort((first, second) => second.score - first.score);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [seedsId, answer, tops, byArtist, sizes.known, sizes.missing, skip]);

  return {
    suggestions,
    /** The artists similar to the seeds' ones, once they are in. */
    similar: answer?.id === seedsId ? answer.similar : null,
    /** The records that are not on the timeline are still being looked up. */
    searching: seeds.length > 0 && sizes.missing > 0 && tops?.id !== seedsId && failure?.id !== seedsId,
    error: failure?.id === seedsId ? failure.error : null,
  };
}
