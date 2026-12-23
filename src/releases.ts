import {normalize, tidy} from './likes';
import {artistKeys} from './similar';
import type {Album, Medium, Owned, Wish} from './types';
import {finderOf, wishKey} from './wishes';

export interface ReleaseLink {
  label: string;
  url: string;
}

const NAMES: Record<Medium, string> = {vinyl: 'Vinyl', cd: 'CD', other: 'Wanted'};
const page = (id: number) => `https://www.discogs.com/release/${id}`;

/** The records of the collection that are this one, whatever the edition. */
export function ownedOf(records: Owned[], artist: string, title: string) {
  const names = artistKeys(artist);
  const name = normalize(title);
  return records.filter(
    record => normalize(record.title) === name && [...artistKeys(record.artist)].some(key => names.has(key)),
  );
}

/**
 * An album's own pages on Discogs: the copies owned, then the pressings wanted. For any other album Discogs' search,
 * as its page is not known here.
 */
export function releasesOf({artist, title}: Album, wishes: Wish[], records: Owned[]): ReleaseLink[] {
  const copies = ownedOf(records, artist, title).flatMap(record => record.copies ?? []);
  const owned = [...new Set(copies.map(({id}) => id))];
  const wanted = (finderOf(wishes)(wishKey(artist, title))?.pressings ?? []).filter(({id}) => !owned.includes(id));
  const links = [
    ...owned.map((id, place) => ({label: owned.length > 1 ? `Your copy ${place + 1}` : 'Your copy', url: page(id)})),
    ...wanted.map(({id, medium}) => ({label: NAMES[medium], url: page(id)})),
  ];
  if (links.length > 0) return links;
  const query = new URLSearchParams({q: `${artist} ${tidy(title) || title}`, type: 'master'});
  return [{label: 'Find the record', url: `https://www.discogs.com/search/?${query}`}];
}
