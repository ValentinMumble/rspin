import {normalize} from './likes';
import type {Format} from './shops';
import type {AddedOn, Album, Medium, Wish} from './types';

/*
 * What a wishlist is made of, apart from where it is kept (wishlist.ts): finding a record on it, adding one, taking one
 * off, and sorting.
 */

/** One wish per record, whatever the edition. */
export const wishKey = (artist: string, title: string) => `${normalize(artist)}|${normalize(title)}`;

export function wishOf(record: {artist: string; title: string; year: number | null; cover: string | null}): Wish {
  const {artist, title, year, cover} = record;
  return {key: wishKey(artist, title), artist, title, year, cover, addedAt: new Date().toISOString()};
}

export const albumWish = (album: Album) =>
  wishOf({artist: album.artist, title: album.title, year: album.year, cover: album.spotify?.coverSmall ?? null});

interface Sortable {
  artist: string;
  title: string;
  year: number | null;
  addedAt: string | null;
  /** How much it is wanted, 0 to 5: wishes only. */
  rating?: number;
}

interface Sorting {
  label: string;
  compare: (first: Sortable, second: Sortable) => number;
  /** The heading a record goes under in this order. */
  section: (record: Sortable) => string;
}

export type Order = 'added' | 'released' | 'name' | 'artist' | 'priority';

/** Ways to sort the wishlist and the collection. Records with no known day or year come last. */
export const ORDERS: Record<Order, Sorting> = {
  added: {
    label: 'Date added',
    compare: (first, second) => (second.addedAt ?? '').localeCompare(first.addedAt ?? ''),
    section: record => (record.addedAt ? dayName(new Date(record.addedAt)) : 'No date'),
  },
  released: {
    label: 'Released',
    compare: (first, second) => (first.year ?? Infinity) - (second.year ?? Infinity) || 0,
    section: record => (record.year ? `${record.year - (record.year % 10)}s` : 'No year'),
  },
  name: {
    label: 'Name',
    compare: (first, second) => byName(first.title, second.title),
    section: record => initial(record.title),
  },
  artist: {
    label: 'Artist',
    compare: (first, second) =>
      byName(first.artist, second.artist) || (first.year ?? Infinity) - (second.year ?? Infinity) || 0,
    section: record => record.artist,
  },
  priority: {
    label: 'Priority',
    compare: (first, second) =>
      (second.rating ?? 0) - (first.rating ?? 0) || (second.addedAt ?? '').localeCompare(first.addedAt ?? ''),
    section: ({rating = 0}) => (rating ? `${'★'.repeat(rating)}` : 'No priority yet'),
  },
};

/** The orders that make sense for records you own: they have no priority. */
export const SHELF_ORDERS: Order[] = ['artist', 'name', 'released', 'added'];

const alphabet = new Intl.Collator(undefined, {numeric: true});

/** As on a record shelf: "The Velvet Underground" goes under V. */
const byName = (first: string, second: string) =>
  alphabet.compare(normalize(first) || first, normalize(second) || second);

export function initial(name: string) {
  const letter = (normalize(name) || name).charAt(0).toUpperCase();
  return /\d/.test(letter) ? '0-9' : letter;
}

const month = new Intl.DateTimeFormat('en-GB', {month: 'long', year: 'numeric'});

/** "Today", "Yesterday", "Last 7 days", then the month. */
function dayName(date: Date) {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  if (date >= midnight) return 'Today';
  const daysAgo = Math.ceil((midnight.getTime() - date.getTime()) / (24 * 60 * 60 * 1000));
  if (daysAgo === 1) return 'Yesterday';
  if (daysAgo < 7) return 'Last 7 days';
  return month.format(date);
}

/** A heading in the bar that jumps to it: "April" for a month of this year, "2025" for all those of an earlier one. */
export function jumpName(section: string) {
  const [, name, year] = /^(\p{L}+) (\d{4})$/u.exec(section) ?? [];
  if (!year) return section;
  return Number(year) === new Date().getFullYear() ? name : year;
}

/** "The Stooges" made what "Iggy and the Stooges" did: Discogs may credit a record a little differently. */
const sameArtist = (first: string, second: string) =>
  ` ${first} `.includes(` ${second} `) || ` ${second} `.includes(` ${first} `);

/** Finds a record by its key, by title then by artist. */
export function finder<T>(records: T[], keyOf: (record: T) => string) {
  const byTitle = new Map<string, {artist: string; record: T}[]>();
  for (const record of records) {
    const [artist, title] = keyOf(record).split('|');
    byTitle.set(title, [...(byTitle.get(title) ?? []), {artist, record}]);
  }
  return (key: string) => {
    const [artist, title] = key.split('|');
    const found = byTitle.get(title) ?? [];
    return (found.find(item => item.artist === artist) ?? found.find(item => sameArtist(item.artist, artist)))?.record;
  };
}

export const finderOf = <T extends {key: string}>(records: T[]) => finder(records, record => record.key);

/** What a record is wished on. */
export function wishedOn({pressings = [], mediums = []}: Wish): Medium[] {
  const on = new Set([...pressings.map(({medium}) => medium), ...mediums]);
  return on.size ? [...on] : ['vinyl', 'cd'];
}

const daysOf = (wish: Wish): AddedOn =>
  Object.fromEntries(wishedOn(wish).map(medium => [medium, wish.added?.[medium] ?? wish.addedAt]));

/** A record with the day it was added on this format, or the last day it was added on any. */
export function addedOn<T extends {addedAt: string | null; added?: AddedOn}>(record: T, format: Format): T {
  const days = format === 'any' ? Object.values(record.added ?? {}) : [record.added?.[format]];
  return {
    ...record,
    addedAt:
      days
        .filter(day => day !== undefined)
        .sort()
        .at(-1) ?? record.addedAt,
  };
}

/** A record already wished for, wished on something more. */
export const joined = (known: Wish | undefined, added: Wish): Wish =>
  known
    ? {
        ...known,
        added: {...daysOf(added), ...daysOf(known)},
        mediums: [...new Set([...(known.mediums ?? []), ...(added.mediums ?? [])])],
        pressings: [...(known.pressings ?? []), ...(added.pressings ?? [])],
      }
    : added;

/** A record no longer wished on this, or at all with no medium. Null when nothing is left. */
export function without(wish: Wish, medium: Medium | null): Wish | null {
  const mediums = wishedOn(wish).filter(one => medium !== null && one !== medium);
  if (mediums.length === 0) return null;
  const left = {...wish, mediums, pressings: wish.pressings?.filter(one => one.medium !== medium)};
  return {...left, added: daysOf(left)};
}

/** A change made on Discogs. */
export interface Sent {
  at: number;
  on: boolean;
  /** With the pressings that were added or removed. */
  wish: Wish;
}

/** Discogs' list after one change. */
export function changed(wishes: Wish[], {on, wish}: Sent): Wish[] {
  const ids = new Set(wish.pressings?.map(({id}) => id));
  const left = wishes
    .map(item => ({...item, pressings: item.pressings?.filter(({id}) => !ids.has(id))}))
    .filter(item => item.pressings?.length !== 0)
    .map(item => ({...item, added: daysOf(item)}));
  if (!on) return left;
  const known = finderOf(left)(wish.key);
  return [...left.filter(item => item !== known), joined(known, wish)];
}

/** "12 records, 1967 to 1994" */
export function countOf(records: {year: number | null}[]) {
  if (records.length === 0) return 'No record yet';
  const years = records.flatMap(({year}) => year ?? []);
  const span = years.length > 1 ? `, ${Math.min(...years)} to ${Math.max(...years)}` : '';
  return `${records.length} ${records.length === 1 ? 'record' : 'records'}${span}`;
}
