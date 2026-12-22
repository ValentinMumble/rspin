import type {BuyPlan} from '../src/types';
import {addWant, rateWants, removeWants, wantlist} from './_lib/discogs.js';
import {bearerToken, handle, HttpError, json, readJson} from './_lib/http.js';
import {isAdmin} from './_lib/spotify.js';
import {BUY_PLAN, redis} from './_lib/store.js';

/*
 * The owner's wishlist is their Discogs wantlist. Visitors keep theirs in their own browser: nothing of it comes here.
 */

async function requireOwner(request: Request) {
  if (!(await isAdmin(bearerToken(request)))) throw new HttpError(403, "Only the site owner's wishlist is here");
}

/** The wishlist shows without its plan when the store does not answer. */
async function buyPlan() {
  try {
    return await redis().get<BuyPlan>(BUY_PLAN);
  } catch {
    return null;
  }
}

const isText = (value: unknown, most: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= most;

/** GET /api/wishlist: the owner's wishlist, null while the site has no Discogs key, and their buy plan. */
export function GET(request: Request) {
  return handle(async () => {
    await requireOwner(request);
    if (!process.env.DISCOGS_TOKEN) return json({wishes: null, plan: null});
    const [wishes, plan] = await Promise.all([wantlist(), buyPlan()]);
    return json({wishes, plan});
  });
}

/**
 * POST /api/wishlist { add: { artist, title }, format?: 'vinyl' | 'cd' }: puts a record on it, and answers with it.
 * POST /api/wishlist { remove: [Discogs' ids of its pressings] }: takes a record off.
 * POST /api/wishlist { rate: [Discogs' ids of its pressings], rating: 0 to 5 }: says how much it is wanted.
 */
export function POST(request: Request) {
  return handle(async () => {
    await requireOwner(request);
    const {add, format, remove, rate, rating} = await readJson(request);
    const ids = (list: unknown): list is number[] =>
      Array.isArray(list) && list.length <= 50 && list.every(Number.isSafeInteger);
    if (ids(rate) && Number.isInteger(rating) && (rating as number) >= 0 && (rating as number) <= 5) {
      await rateWants(rate, rating as number);
      return json({rated: rate.length});
    }
    if (Array.isArray(remove) && remove.length <= 50 && remove.every(Number.isSafeInteger)) {
      await removeWants(remove as number[]);
      return json({removed: remove.length});
    }
    const {artist, title} = (add ?? {}) as {artist?: unknown; title?: unknown};
    if (!isText(artist, 200) || !isText(title, 300)) throw new HttpError(400, 'Not a record');
    return json({wish: await addWant(artist, title, format === 'vinyl' ? 'Vinyl' : format === 'cd' ? 'CD' : null)});
  });
}
