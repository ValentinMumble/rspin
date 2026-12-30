import type {Album} from '../src/types';
import {handle, HttpError, json} from './_lib/http.js';
import {allAlbums, removeAlbum} from './_lib/lists.js';
import {ALBUMS, redis, SPOTIFY_IDS} from './_lib/store.js';

/** GET /api/albums: every album on the timeline. */
export function GET(request: Request) {
  return handle(request, async () => {
    const albums = Object.values(await allAlbums()).sort(
      (first, second) =>
        first.date.localeCompare(second.date) ||
        first.artist.localeCompare(second.artist) ||
        first.id.localeCompare(second.id),
    );
    return json({albums});
  });
}

/** DELETE /api/albums?id=: takes an album off the timeline. */
export function DELETE(request: Request) {
  return handle(request, async () => {
    const id = new URL(request.url).searchParams.get('id') ?? '';
    const album = await redis().hget<Album>(ALBUMS, id);
    if (!album) throw new HttpError(404, 'No such album on the timeline');
    await removeAlbum(id);
    if (album.spotify) await redis().srem(SPOTIFY_IDS, album.spotify.id);
    return json({removed: id});
  });
}
