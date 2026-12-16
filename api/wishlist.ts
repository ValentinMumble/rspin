import {addWant, removeWants, wantlist} from './_lib/discogs.js';
import {bearerToken, handle, HttpError, json, readJson} from './_lib/http.js';
import {isAdmin} from './_lib/spotify.js';

/*
 * The owner's wishlist is their Discogs wantlist. Visitors keep theirs in their own browser: nothing of it comes here.
 */

async function requireOwner(request: Request) {
  if (!(await isAdmin(bearerToken(request)))) throw new HttpError(403, "Only the site owner's wishlist is here");
}

const isText = (value: unknown, most: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= most;

/** GET /api/wishlist: the owner's wishlist. Null while the site has no Discogs key. */
export function GET(request: Request) {
  return handle(async () => {
    await requireOwner(request);
    return json({wishes: process.env.DISCOGS_TOKEN ? await wantlist() : null});
  });
}

/**
 * POST /api/wishlist { add: { artist, title }, format?: 'vinyl' | 'cd' }: puts a record on it, and answers with it.
 * POST /api/wishlist { remove: [Discogs' ids of its pressings] }: takes a record off.
 */
export function POST(request: Request) {
  return handle(async () => {
    await requireOwner(request);
    const {add, format, remove} = await readJson(request);
    if (Array.isArray(remove) && remove.length <= 50 && remove.every(Number.isSafeInteger)) {
      await removeWants(remove as number[]);
      return json({removed: remove.length});
    }
    const {artist, title} = (add ?? {}) as {artist?: unknown; title?: unknown};
    if (!isText(artist, 200) || !isText(title, 300)) throw new HttpError(400, 'Not a record');
    return json({wish: await addWant(artist, title, format === 'vinyl' ? 'Vinyl' : format === 'cd' ? 'CD' : null)});
  });
}
