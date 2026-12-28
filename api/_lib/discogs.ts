/** The owner's collection and wantlist, and used prices, on Discogs, with their personal key (DISCOGS_TOKEN). */
import type {AddedOn, CollectionValue, Community, Copy, Medium, Offer, Owned, Wish} from '../../src/types';
import {env, HttpError} from './http.js';
import {normalize, tidy} from './names.js';

async function discogs<T>(route: string, method: 'GET' | 'PUT' | 'POST' | 'DELETE' = 'GET', body?: object): Promise<T> {
  const response = await fetch(`https://api.discogs.com/${route}`, {
    method,
    headers: {
      Authorization: `Discogs token=${env('DISCOGS_TOKEN')}`,
      'User-Agent': 'Rspin/0.1 +https://rspin.vumble.dev',
      ...(body && {'Content-Type': 'application/json'}),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401) throw new HttpError(502, 'Discogs refused the key: make a new one');
  if (response.status === 429) throw new HttpError(503, 'Discogs is busy, try again in a minute');
  // Taking off a record that is already off is fine.
  if (response.status === 204 || (method === 'DELETE' && response.status === 404)) return null as T;
  if (!response.ok) throw new HttpError(502, `Discogs answered ${response.status}`);
  return (await response.json()) as T;
}

let user: string | null = null;

/** Whose key it is. */
async function username() {
  user ??= (await discogs<{username: string}>('oauth/identity')).username;
  return encodeURIComponent(user);
}

interface Listed {
  date_added?: string;
  rating?: number;
  basic_information: {
    title: string;
    year: number;
    cover_image?: string;
    artists: {name: string}[];
    formats?: {name: string}[];
  };
}

interface Page {
  pagination: {pages: number};
}

export interface CollectionPage extends Page {
  releases: (Listed & {id: number; instance_id: number; folder_id: number})[];
}

/** 100 records a page: 5,000 records at most. */
const MOST_PAGES = 50;

async function everyPage<T extends Page>(route: string): Promise<T[]> {
  const pages = [await discogs<T>(`${route}?per_page=100&page=1`)];
  const count = Math.min(pages[0].pagination.pages, MOST_PAGES);
  // One after the other: Discogs takes 60 requests a minute.
  for (let page = 2; page <= count; page += 1) pages.push(await discogs<T>(`${route}?per_page=100&page=${page}`));
  return pages;
}

/** Records Discogs lists under another title than the one everybody uses. */
const KNOWN_AS: Record<string, string> = {
  'led zeppelin|untitled': 'Led Zeppelin IV',
  'angelo badalamenti|twin peaks': 'Music From Twin Peaks',
  'chuck berry|berry is on top': 'Chuck Berry Is on Top',
  'pink floyd|soundtrack from the film more': 'More',
  'suicide|alan vega martin rev': 'Suicide: Alan Vega and Martin Rev',
};

/** "Cluster (4)": Discogs numbers the artists that share a name, and stars the ones written another way. */
const unnumbered = (name: string) => name.replace(/ \(\d+\)(?=$|,| &)/g, '').replace(/\*/g, '');

const knownAs = (artist: string, title: string) => KNOWN_AS[`${normalize(artist)}|${normalize(title)}`] ?? title;

/** A record as everybody names it, and its key: one per artist and title, whatever the pressing. */
function named(record: Pick<Listed['basic_information'], 'title' | 'artists'>) {
  const artist = record.artists.map(({name}) => unnumbered(name)).join(' & ');
  const title = knownAs(artist, tidy(record.title) || record.title);
  return {key: `${normalize(artist)}|${normalize(title)}`, artist, title};
}

/** The day of the first one, of several copies or pressings. */
const firstDay = (days: (string | null | undefined)[]) =>
  days
    .flatMap(day => (day ? [new Date(day).toISOString()] : []))
    .sort()
    .at(0) ?? null;

/** The day of the first copy on each format. */
const addedOn = (known: AddedOn | undefined, mediums: Medium[], added: string | undefined): AddedOn => ({
  ...known,
  ...Object.fromEntries(mediums.map(medium => [medium, firstDay([known?.[medium], added]) ?? undefined])),
});

/** Discogs lists these as formats, next to what is in the box. */
const PACKAGING = /^(box set|all media)$/i;

function mediumOf(format: string): Medium {
  if (/vinyl|lathe|shellac|acetate|flexi/i.test(format)) return 'vinyl';
  return /cd/i.test(format) ? 'cd' : 'other';
}

const mediumsOf = (record: Listed['basic_information']) =>
  (record.formats ?? []).filter(format => !PACKAGING.test(format.name)).map(format => mediumOf(format.name));

/** The records of the collection, one per artist and title, with every medium it is owned on. */
export function ownedFrom(pages: CollectionPage[]): Owned[] {
  const owned = new Map<string, Owned>();
  for (const release of pages.flatMap(page => page.releases)) {
    const {basic_information: record, date_added: added, rating = 0} = release;
    const {key, artist, title} = named(record);
    const known = owned.get(key);
    owned.set(key, {
      key,
      artist,
      title,
      // The oldest pressing is the closest to the record's own year.
      year: Math.min(known?.year ?? Infinity, record.year || Infinity) || null,
      cover: known?.cover ?? record.cover_image ?? null,
      mediums: [...new Set([...(known?.mediums ?? []), ...mediumsOf(record)])],
      addedAt: firstDay([known?.addedAt, added]),
      added: addedOn(known?.added, mediumsOf(record), added),
      rating: Math.max(known?.rating ?? 0, rating),
      copies: [...(known?.copies ?? []), {id: release.id, instance: release.instance_id, folder: release.folder_id}],
    });
  }
  return [...owned.values()].map(record => ({...record, year: Number.isFinite(record.year) ? record.year : null}));
}

export async function collection(): Promise<Owned[]> {
  return ownedFrom(await everyPage<CollectionPage>(`users/${await username()}/collection/folders/0/releases`));
}

interface Release {
  title: string;
  year: number;
  master_id?: number | null;
  artists: {name: string}[];
  genres?: string[];
  styles?: string[];
}

/** What Discogs says of a record. */
export interface DiscogsRecord {
  key: string;
  artist: string;
  title: string;
  /** Each artist by name. */
  artists: string[];
  /** When it first came out, whatever the pressing. */
  year: number | null;
  /** Its styles, then its genres, which say less. */
  tags: {name: string; weight: number}[];
}

/** Genres that hold too many things to say one. */
const VAGUE = /^(folk, world, & country|stage & screen)$/i;

/** A record, from one of its pressings. */
export async function recordOf(id: number): Promise<DiscogsRecord> {
  const release = await discogs<Release>(`releases/${id}`);
  const master = release.master_id ? await discogs<{year: number}>(`masters/${release.master_id}`) : null;
  const years = [release.year, master?.year ?? 0].filter(year => year > 0);
  const styles = (release.styles ?? []).map(name => name.toLowerCase());
  const genres = (release.genres ?? [])
    .filter(name => !VAGUE.test(name))
    .flatMap(name => name.toLowerCase().split(' / '))
    .filter(name => !styles.includes(name));
  return {
    ...named(release),
    artists: release.artists.map(({name}) => unnumbered(name)),
    year: years.length ? Math.min(...years) : null,
    tags: [...styles.map(name => ({name, weight: 100})), ...genres.map(name => ({name, weight: 60}))],
  };
}

/** Takes the owner's stars off pressings, owned or wanted: sent as 0, Discogs says yes and keeps them. */
async function clearStars(releases: number[]) {
  const name = await username();
  await Promise.all(releases.map(id => discogs<null>(`releases/${id}/rating/${name}`, 'DELETE')));
}

/** Sets the owner's stars on a record, on each of its copies: 0 takes them off. */
export async function rateCopies(copies: Copy[], rating: number) {
  if (rating === 0) return clearStars(copies.map(({id}) => id));
  const route = `users/${await username()}/collection/folders`;
  await Promise.all(
    copies.map(({id, instance, folder}) =>
      discogs<null>(`${route}/${folder}/releases/${id}/instances/${instance}`, 'POST', {rating}),
    ),
  );
}

interface Want extends Listed {
  /** The pressing. */
  id: number;
  /** Discogs' stars, 0 when none. */
  rating?: number;
}

/** The records of a wantlist: one per artist and title, with all its pressings. */
function wishesFrom(wants: Want[]): Wish[] {
  const wishes = new Map<string, Wish>();
  for (const {id, date_added: added, basic_information: record, rating = 0} of wants) {
    const {key, artist, title} = named(record);
    const known = wishes.get(key);
    const mediums = mediumsOf(record);
    const medium = (['vinyl', 'cd'] as const).find(one => mediums.includes(one)) ?? 'other';
    wishes.set(key, {
      key,
      artist,
      title,
      year: Math.min(known?.year ?? Infinity, record.year || Infinity),
      cover: known?.cover ?? record.cover_image ?? null,
      addedAt: firstDay([known?.addedAt, added]) ?? new Date().toISOString(),
      added: addedOn(known?.added, [medium], added),
      pressings: [...(known?.pressings ?? []), {id, medium}],
      rating: Math.max(known?.rating ?? 0, rating),
    });
  }
  return [...wishes.values()].map(wish => ({...wish, year: Number.isFinite(wish.year) ? wish.year : null}));
}

export async function wantlist(): Promise<Wish[]> {
  const pages = await everyPage<Page & {wants: Want[]}>(`users/${await username()}/wants`);
  return wishesFrom(pages.flatMap(page => page.wants));
}

/** A wantlist holds pressings, not records: a wished record goes on it as its most common one. */
const WANTED = 1;

const WRITTEN = {Vinyl: 'vinyl', CD: 'CD'};

export async function addWant(artist: string, title: string, format: 'Vinyl' | 'CD' | null): Promise<Wish> {
  const found = await pressingsOf(artist, title, format);
  // An LP with the CD in it counts as vinyl.
  const pressings = format === 'CD' ? found.filter(item => !item.format?.includes('Vinyl')) : found;
  if (pressings.length === 0) throw new HttpError(404, `it does not have it${format ? ` on ${WRITTEN[format]}` : ''}`);
  const route = `users/${await username()}/wants`;
  const wants = await Promise.all(pressings.slice(0, WANTED).map(({id}) => discogs<Want>(`${route}/${id}`, 'PUT')));
  const wishes = wishesFrom(wants);
  return {...wishes[0], pressings: wishes.flatMap(wish => wish.pressings ?? [])};
}

/** Sets how much a record is wanted, on each of its pressings. In the address, Discogs says yes and drops the stars. */
export async function rateWants(releases: number[], rating: number) {
  if (rating === 0) return clearStars(releases);
  const route = `users/${await username()}/wants`;
  await Promise.all(releases.map(id => discogs<Want>(`${route}/${id}`, 'PUT', {rating})));
}

/** "€1,234.56" */
const euros = (amount: string) => Number(amount.replace(/[^\d.]/g, '')) || 0;

/** What the collection is worth, from Discogs' sold prices. */
export async function collectionValue(): Promise<CollectionValue> {
  const value = await discogs<Record<'minimum' | 'median' | 'maximum', string>>(
    `users/${await username()}/collection/value?curr_abbr=EUR`,
  );
  return {minimum: euros(value.minimum), median: euros(value.median), maximum: euros(value.maximum)};
}

export async function removeWants(releases: number[]) {
  const route = `users/${await username()}/wants`;
  await Promise.all(releases.map(id => discogs<null>(`${route}/${id}`, 'DELETE')));
}

interface Found {
  id: number;
  /** "Artist - Title" */
  title: string;
  master_id: number | null;
  /** "Vinyl", "LP", "Album"... */
  format?: string[];
  community?: {have?: number};
}

interface Stats {
  num_for_sale: number | null;
  lowest_price: {value: number} | null;
}

/** Pressings whose price is read: the most owned ones are the most sold, and each costs a request (60 a minute). */
const PRESSINGS = 3;

/** "Eno" and "Brian Eno", "Neil Young With Crazy Horse" and "Neil Young & Crazy Horse". */
function sameArtist(first: string, second: string) {
  const [one, other] = [first, second].map(name => ` ${normalize(name.replace(/ with /gi, ' & '))} `);
  return one.includes(other) || other.includes(one);
}

/** Whether a search result is this record. */
function isRecord(item: Found, artist: string, title: string) {
  const [by, ...rest] = item.title.split(' - ');
  const name = unnumbered(by);
  return normalize(knownAs(name, rest.join(' - '))) === normalize(title) && sameArtist(name, artist);
}

const have = (item: Found) => item.community?.have ?? 0;

/** The pressings of a record, the most owned first. */
async function pressingsOf(artist: string, title: string, format: 'Vinyl' | 'CD' | null) {
  // A plain search, then only the results that are this record: Discogs' artist filter misses names like "NEU!".
  const query = new URLSearchParams({type: 'release', q: `${artist} ${title}`, per_page: '100'});
  if (format) query.set('format', format);
  const {results} = await discogs<{results: Found[]}>(`database/search?${query}`);
  const common = results
    .filter(item => isRecord(item, artist, title))
    .sort((first, second) => have(second) - have(first));
  return common.filter(item => (item.master_id ?? null) === (common[0].master_id ?? null));
}

async function ratingOf(pressing: number): Promise<Community> {
  const release = await discogs<{community?: {rating?: {average: number; count: number}}}>(`releases/${pressing}`);
  const {average = 0, count = 0} = release.community?.rating ?? {};
  return {rating: average, votes: count};
}

/** The main pressing of a record, from the page that gathers them all. Null when it has none. */
async function mainPressing(artist: string, title: string) {
  const query = new URLSearchParams({type: 'master', q: `${artist} ${title}`, per_page: '100'});
  const {results} = await discogs<{results: Found[]}>(`database/search?${query}`);
  const [master] = results
    .filter(item => isRecord(item, artist, title))
    .sort((first, second) => have(second) - have(first));
  return master ? (await discogs<{main_release: number}>(`masters/${master.id}`)).main_release : null;
}

/** Under this many votes, it may be a rare pressing: a search gives 100, and a hits album can take them all. */
const FEW_VOTES = 100;

/** What members give a record: they vote on a pressing, so its most owned one has the most votes. Null with none. */
export async function communityRating(artist: string, title: string): Promise<Community | null> {
  const [pressing] = await pressingsOf(artist, title, null);
  const found = [pressing ? await ratingOf(pressing.id) : {rating: 0, votes: 0}];
  if (found[0].votes < FEW_VOTES) {
    const main = await mainPressing(artist, title);
    if (main && main !== pressing?.id) found.push(await ratingOf(main));
  }
  const [best] = found.sort((first, second) => second.votes - first.votes);
  return best.votes > 0 ? best : null;
}

/** The cheapest copy for sale among the most common pressings of a record, before shipping. Null when none is. */
export async function offer(artist: string, title: string, format: 'Vinyl' | 'CD' | null): Promise<Offer | null> {
  const pressings = (await pressingsOf(artist, title, format)).slice(0, PRESSINGS);
  const master = pressings[0]?.master_id ?? null;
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
