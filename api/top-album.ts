import {topAlbum} from './_lib/deezer.js';
import {handle, HttpError, json, keptFor} from './_lib/http.js';

/**
 * GET /api/top-album?artist=&near=A&near=B: the artist's best-liked studio album on Deezer. `near` names artists it
 * should sound like, to tell apart two that share a name.
 */
export function GET(request: Request) {
  return handle(request, async () => {
    const params = new URL(request.url).searchParams;
    const artist = (params.get('artist') ?? '').trim();
    const near = params.getAll('near').slice(0, 5);
    if (!artist || [artist, ...near].some(name => name.length > 200)) throw new HttpError(400, 'Give an artist name');
    const album = await topAlbum(artist, near);
    return json({album}, keptFor(604800));
  });
}
