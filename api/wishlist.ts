import type {Wish} from '../src/types';
import {bearerToken, handle, HttpError, json, readJson} from './_lib/http.js';
import {isAdmin} from './_lib/spotify.js';
import {redis, WISHLIST} from './_lib/store.js';

/*
 * The owner's wishlist, the same on every device. Visitors keep theirs in their own browser: nothing of it comes here.
 */

async function requireOwner(request: Request) {
  if (!(await isAdmin(bearerToken(request)))) throw new HttpError(403, "Only the site owner's wishlist is kept here");
}

const isText = (value: unknown, most: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= most;

/** A wish with only the fields it should have, or null when something is off. */
function cleanWish(value: unknown): Wish | null {
  if (!value || typeof value !== 'object') return null;
  const {key, artist, title, year, cover, addedAt} = value as Partial<Record<keyof Wish, unknown>>;
  if (!isText(key, 400) || !isText(artist, 200) || !isText(title, 300) || !isText(addedAt, 40)) return null;
  return {
    key,
    artist,
    title,
    year: typeof year === 'number' && Number.isInteger(year) ? year : null,
    cover: isText(cover, 500) && cover.startsWith('https://') ? cover : null,
    addedAt,
  };
}

const readAll = async () => Object.values((await redis().hgetall<Record<string, Wish>>(WISHLIST)) ?? {});

/** GET /api/wishlist: the owner's wishlist. */
export function GET(request: Request) {
  return handle(async () => {
    await requireOwner(request);
    return json({wishes: await readAll()});
  });
}

/** POST /api/wishlist { add?: wishes, remove?: keys }: changes it, and answers with the whole list. */
export function POST(request: Request) {
  return handle(async () => {
    await requireOwner(request);
    const {add = [], remove = []} = await readJson(request);
    if (!Array.isArray(add) || !Array.isArray(remove) || add.length > 500 || remove.length > 500) {
      throw new HttpError(400, 'Expected lists of records to add and to remove');
    }
    const wishes = add.map(cleanWish);
    if (wishes.includes(null) || !remove.every(key => isText(key, 400))) throw new HttpError(400, 'Not a record');
    const store = redis();
    if (wishes.length) await store.hset(WISHLIST, Object.fromEntries(wishes.map(wish => [wish!.key, wish])));
    if (remove.length) await store.hdel(WISHLIST, ...(remove as string[]));
    return json({wishes: await readAll()});
  });
}
