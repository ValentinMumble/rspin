import {similarArtists, type SimilarArtist} from './_lib/deezer.js';
import {clientIp, handle, HttpError, json} from './_lib/http.js';
import {rateLimit, redis, SIMILAR} from './_lib/store.js';

const MOST_ARTISTS = 60;
/** Artists of the timeline are in the store; this many others at most are looked up in one request. */
const MOST_LOOKUPS = 12;
const KEPT = 50;

/** "Neil Young & Crazy Horse", "The Velvet Underground & Nico": falls back to the first name. */
async function lookUp(artist: string) {
  const found = await similarArtists(artist);
  return found.length === 0 && artist.includes(' & ') ? similarArtists(artist.split(' & ')[0]) : found;
}

/** GET /api/similar?artist=A&artist=B: artists similar to each one, the best match first, by artist. */
export function GET(request: Request) {
  return handle(async () => {
    const artists = [...new Set(new URL(request.url).searchParams.getAll('artist').map(name => name.trim()))];
    if (artists.length === 0 || artists.length > MOST_ARTISTS || artists.some(name => !name || name.length > 200)) {
      throw new HttpError(400, `Give 1 to ${MOST_ARTISTS} artist names`);
    }
    await rateLimit(`similar:${clientIp(request)}`, 300, 3600);
    const stored = (await redis().hmget<Record<string, [string, number][] | null>>(SIMILAR, ...artists)) ?? {};
    const similar: Record<string, SimilarArtist[]> = {};
    for (const artist of artists) {
      const pairs = stored[artist];
      if (pairs?.length) similar[artist] = pairs.slice(0, KEPT).map(([name, match]) => ({name, match}));
    }
    const others = artists.filter(artist => !similar[artist]);
    let complete = others.length <= MOST_LOOKUPS;
    await Promise.all(
      others.slice(0, MOST_LOOKUPS).map(async artist => {
        try {
          similar[artist] = await lookUp(artist);
        } catch (error) {
          console.error('No similar artists for', artist, error);
          complete = false;
        }
      }),
    );
    // An answer with a gap (Deezer was busy) is asked again soon instead of staying for a week.
    const age = complete ? 's-maxage=604800, stale-while-revalidate=86400' : 's-maxage=60';
    return json({similar}, {headers: {'Cache-Control': `public, ${age}`}});
  });
}
