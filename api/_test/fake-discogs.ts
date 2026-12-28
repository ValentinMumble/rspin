import {vi} from 'vitest';

export interface Pressing {
  id: number;
  artist: string;
  title: string;
  year: number;
  formats: string[];
  /** How many people own it. */
  have: number;
  master: number | null;
  /** Too far down for the search of pressings, which stops at 100. */
  buried?: boolean;
  /** What members give it. */
  rating?: {average: number; count: number};
}

export const pressing = (id: number, artist: string, title: string, rest: Partial<Pressing> = {}): Pressing => ({
  ...{id, artist, title, year: 1977, formats: ['Vinyl'], have: 100, master: 1},
  ...rest,
});

/** A Discogs account in memory: its wantlist, and what can be found there. Only "owner-token" is the owner's. */
export function fakeDiscogs(known: Pressing[], wanted: {id: number; added: string; rating?: number}[] = []) {
  const account = {wants: [...wanted], writes: [] as string[], busy: false};
  const wantOf = ({id, added, rating = 0}: {id: number; added: string; rating?: number}) => {
    const item = known.find(one => one.id === id);
    if (!item) throw new Error(`No pressing ${id}`);
    const {title, year, artist, formats} = item;
    const record = {title, year, artists: [{name: artist}], formats: formats.map(name => ({name}))};
    return {id, rating, date_added: added, basic_information: record};
  };
  const answer = (url: URL, method: string, body: unknown): Response => {
    if (url.pathname === '/oauth/identity') return Response.json({username: 'tester'});
    if (account.busy) return Response.json({}, {status: 429});
    const main = Number(url.pathname.match(/^\/masters\/(\d+)$/)?.[1]);
    if (main) return Response.json({main_release: known.find(item => item.master === main)?.id});
    if (url.searchParams.get('type') === 'master') {
      const results = known.map(({artist, title, have, master}) => ({
        ...{id: master, title: `${artist} - ${title}`, master_id: master, community: {have}},
      }));
      return Response.json({results});
    }
    if (url.pathname === '/database/search') {
      const format = url.searchParams.get('format');
      const results = known
        .filter(item => !item.buried && (!format || item.formats.includes(format)))
        .map(({id, artist, title, formats, have, master}) => ({
          ...{id, title: `${artist} - ${title}`, master_id: master, format: formats, community: {have}},
        }));
      return Response.json({results});
    }
    const release = Number(url.pathname.match(/^\/releases\/(\d+)$/)?.[1]);
    if (release) return Response.json({community: {rating: known.find(item => item.id === release)?.rating}});
    const copy = url.pathname.match(/^\/users\/tester\/collection\/folders\/(.+)$/)?.[1];
    if (copy && method === 'POST') {
      account.writes.push(`POST ${copy} ${String(body)}`);
      return new Response(null, {status: 204});
    }
    const cleared = Number(url.pathname.match(/^\/releases\/(\d+)\/rating\/tester$/)?.[1]);
    if (cleared && method === 'DELETE') {
      account.writes.push(`DELETE rating ${cleared}`);
      account.wants = account.wants.map(item => (item.id === cleared ? {...item, rating: 0} : item));
      return new Response(null, {status: 204});
    }
    const id = Number(url.pathname.match(/^\/users\/tester\/wants\/(\d+)$/)?.[1]);
    if (id) {
      // As the real one: stars in the address are ignored.
      const rating = typeof body === 'string' ? (JSON.parse(body) as {rating: number}).rating : null;
      account.writes.push(`${method} ${id}${rating === null ? '' : ` rating ${rating}`}`);
      const listed = account.wants.some(item => item.id === id);
      if (rating !== null) {
        if (!listed) return Response.json({}, {status: 404});
        // Neither does a 0 take the stars off.
        account.wants = account.wants.map(item => (item.id === id ? {...item, rating: rating || item.rating} : item));
        return Response.json(wantOf(account.wants.find(item => item.id === id)!));
      }
      if (method === 'DELETE') {
        account.wants = account.wants.filter(item => item.id !== id);
        return listed ? new Response(null, {status: 204}) : Response.json({}, {status: 404});
      }
      const want = {id, added: '2026-12-16T12:00:00+00:00'};
      if (!listed) account.wants.push(want);
      return Response.json(wantOf(want), {status: 201});
    }
    if (url.pathname === '/users/tester/wants') {
      const size = Number(url.searchParams.get('per_page'));
      const start = (Number(url.searchParams.get('page')) - 1) * size;
      const pages = Math.max(1, Math.ceil(account.wants.length / size));
      return Response.json({pagination: {pages}, wants: account.wants.slice(start, start + size).map(wantOf)});
    }
    throw new Error(`The fake Discogs does not know ${method} ${url.pathname}`);
  };
  vi.stubEnv('DISCOGS_TOKEN', 'test');
  vi.stubEnv('ADMIN_SPOTIFY_USER_ID', 'owner');
  vi.stubGlobal('fetch', async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(input);
    if (url.host === 'api.discogs.com') return answer(url, init.method ?? 'GET', init.body);
    if (url.href.startsWith('https://api.spotify.com/v1/me')) {
      const isOwner = new Headers(init.headers).get('Authorization') === 'Bearer owner-token';
      return Response.json({id: isOwner ? 'owner' : 'visitor'});
    }
    throw new Error(`A test tried to reach ${url.href}`);
  });
  return account;
}
