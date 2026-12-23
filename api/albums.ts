import {handle, json} from './_lib/http.js';
import {allAlbums} from './_lib/lists.js';

/** GET /api/albums: every album on the timeline. The CDN serves it for 5 minutes, then refreshes it in the background. */
export function GET() {
  return handle(async () => {
    const albums = Object.values(await allAlbums()).sort(
      (first, second) =>
        first.date.localeCompare(second.date) ||
        first.artist.localeCompare(second.artist) ||
        first.id.localeCompare(second.id),
    );
    return json({albums}, {headers: {'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=86400'}});
  });
}
