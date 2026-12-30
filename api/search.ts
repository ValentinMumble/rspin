import {handle, HttpError, json} from './_lib/http.js';
import {searchAlbums} from './_lib/spotify.js';
import {redis, SPOTIFY_IDS} from './_lib/store.js';

/** GET /api/search?q=: Spotify albums by name, each marked if already on the timeline. */
export function GET(request: Request) {
  return handle(request, async () => {
    const query = (new URL(request.url).searchParams.get('q') ?? '').trim();
    if (query.length < 2) throw new HttpError(400, 'Type at least two letters');
    if (query.length > 100) throw new HttpError(400, 'That search is too long');
    const candidates = await searchAlbums(query);
    if (candidates.length === 0) return json({results: []});
    const ids = candidates.map(candidate => candidate.spotifyId);
    const published = await redis().smismember(SPOTIFY_IDS, ids);
    return json({
      results: candidates.map((candidate, index) => ({
        ...candidate,
        status: published[index] ? 'published' : null,
      })),
    });
  });
}
