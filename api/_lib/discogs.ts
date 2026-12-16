/** The owner's record collection and used prices on Discogs, read with their personal key (DISCOGS_TOKEN). */
import type {Medium, Offer, Owned} from '../../src/types';
import {env, HttpError} from './http.js';
import {normalize, tidy} from './names.js';

async function discogs<T>(route: string): Promise<T> {
  const response = await fetch(`https://api.discogs.com/${route}`, {
    headers: {
      Authorization: `Discogs token=${env('DISCOGS_TOKEN')}`,
      'User-Agent': 'Rspin/0.1 +https://rspin.vumble.dev',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401) throw new HttpError(502, 'Discogs refused the key: make a new one');
  if (response.status === 429) throw new HttpError(503, 'Discogs is busy, try again in a minute');
  if (!response.ok) throw new HttpError(502, `Discogs answered ${response.status}`);
  return (await response.json()) as T;
}

export interface CollectionPage {
  pagination: {pages: number};
  releases: {
    date_added?: string;
    basic_information: {
      title: string;
      year: number;
      cover_image?: string;
      artists: {name: string}[];
      formats?: {name: string}[];
    };
  }[];
}

/** 100 records a page: 5,000 records at most. */
const MOST_PAGES = 50;

/** Records Discogs lists under another title than the one everybody uses. */
const KNOWN_AS: Record<string, string> = {'led zeppelin|untitled': 'Led Zeppelin IV'};

/** "Cluster (4)": Discogs numbers the artists that share a name, and stars the ones written another way. */
const unnumbered = (name: string) => name.replace(/ \(\d+\)(?=$|,| &)/g, '').replace(/\*/g, '');

/** Discogs lists these as formats, next to what is in the box. */
const PACKAGING = /^(box set|all media)$/i;

function mediumOf(format: string): Medium {
  if (/vinyl|lathe|shellac|acetate|flexi/i.test(format)) return 'vinyl';
  return /cd/i.test(format) ? 'cd' : 'other';
}

/** The records of the collection, one per artist and title, with every medium it is owned on. */
export function ownedFrom(pages: CollectionPage[]): Owned[] {
  const owned = new Map<string, Owned>();
  for (const {basic_information: record, date_added: added} of pages.flatMap(page => page.releases)) {
    const artist = record.artists.map(({name}) => unnumbered(name)).join(' & ');
    const listed = tidy(record.title) || record.title;
    const title = KNOWN_AS[`${normalize(artist)}|${normalize(listed)}`] ?? listed;
    const key = `${normalize(artist)}|${normalize(title)}`;
    const mediums = (record.formats ?? [])
      .filter(format => !PACKAGING.test(format.name))
      .map(format => mediumOf(format.name));
    const known = owned.get(key);
    owned.set(key, {
      key,
      artist,
      title,
      // The oldest pressing is the closest to the record's own year.
      year: Math.min(known?.year ?? Infinity, record.year || Infinity) || null,
      cover: known?.cover ?? record.cover_image ?? null,
      mediums: [...new Set([...(known?.mediums ?? []), ...mediums])],
      // With several copies, the day of the first one.
      addedAt: [known?.addedAt, added && new Date(added).toISOString()].filter(Boolean).sort()[0] ?? null,
    });
  }
  return [...owned.values()].map(record => ({...record, year: Number.isFinite(record.year) ? record.year : null}));
}

export async function collection(): Promise<Owned[]> {
  const {username} = await discogs<{username: string}>('oauth/identity');
  const route = (page: number) =>
    `users/${encodeURIComponent(username)}/collection/folders/0/releases?per_page=100&page=${page}`;
  const pages = [await discogs<CollectionPage>(route(1))];
  const count = Math.min(pages[0].pagination.pages, MOST_PAGES);
  // One after the other: Discogs takes 60 requests a minute.
  for (let page = 2; page <= count; page += 1) pages.push(await discogs<CollectionPage>(route(page)));
  return ownedFrom(pages);
}

interface Found {
  id: number;
  /** "Artist - Title" */
  title: string;
  master_id: number | null;
  community?: {have?: number};
}

interface Stats {
  num_for_sale: number | null;
  lowest_price: {value: number} | null;
}

/** Pressings whose price is read: the most owned ones are the most sold, and each costs a request (60 a minute). */
const PRESSINGS = 3;

/** The cheapest copy for sale among the most common pressings of a record, before shipping. Null when none is. */
export async function offer(artist: string, title: string, format: 'Vinyl' | 'CD' | null): Promise<Offer | null> {
  // A plain search, then only the results that are this record: Discogs' artist filter misses names like "NEU!".
  const query = new URLSearchParams({type: 'release', q: `${artist} ${title}`, per_page: '100'});
  if (format) query.set('format', format);
  const {results} = await discogs<{results: Found[]}>(`database/search?${query}`);
  const have = (item: Found) => item.community?.have ?? 0;
  const common = results
    .filter(item => {
      const [by, ...rest] = item.title.split(' - ');
      return normalize(rest.join(' - ')) === normalize(title) && normalize(unnumbered(by)).includes(normalize(artist));
    })
    .sort((first, second) => have(second) - have(first));
  const master = common[0]?.master_id ?? null;
  const pressings = common.filter(item => (item.master_id ?? null) === master).slice(0, PRESSINGS);
  const stats = await Promise.all(pressings.map(item => discogs<Stats>(`marketplace/stats/${item.id}?curr_abbr=EUR`)));
  const prices = stats.flatMap(({lowest_price: lowest}) => (lowest ? [lowest.value] : []));
  if (prices.length === 0) return null;
  const shop = new URLSearchParams({
    ...(master ? {master_id: String(master), ev: 'mb'} : {release_id: String(pressings[0].id), ev: 'rb'}),
    ...(format && {format}),
    sort: 'price,asc',
  });
  return {
    euros: Math.min(...prices),
    copies: stats.reduce((sum, item) => sum + (item.num_for_sale ?? 0), 0),
    url: `https://www.discogs.com/sell/list?${shop}`,
  };
}
