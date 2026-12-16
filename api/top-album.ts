import {topAlbum} from './_lib/deezer.js';
import {clientIp, handle, HttpError, json} from './_lib/http.js';
import {rateLimit} from './_lib/store.js';

/**
 * GET /api/top-album?artist=&near=A&near=B: the artist's best-liked studio album on Deezer. `near` names artists it
 * should sound like, to tell apart two that share a name.
 */
export function GET(request: Request) {
  return handle(async () => {
    const params = new URL(request.url).searchParams;
    const artist = (params.get('artist') ?? '').trim();
    const near = params.getAll('near').slice(0, 5);
    if (!artist || [artist, ...near].some(name => name.length > 200)) throw new HttpError(400, 'Give an artist name');
    await rateLimit(`top-album:${clientIp(request)}`, 600, 3600);
    const album = await topAlbum(artist, near);
    return json({album}, {headers: {'Cache-Control': 'public, s-maxage=604800, stale-while-revalidate=86400'}});
  });
}
