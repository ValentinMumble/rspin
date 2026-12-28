import {beforeEach, expect, it, vi} from 'vitest';
import type {Album} from '../../src/types';
import {POST} from '../suggest.js';

const saved: Album[] = [];
vi.mock('../_lib/lists.js', () => ({
  allAlbums: async () => Object.fromEntries(saved.map(album => [album.id, album])),
  saveAlbum: async (album: Album) => void saved.push(album),
}));
vi.mock('../_lib/store.js', async original => ({
  ...(await original<object>()),
  redis: () => ({hget: async () => null, sadd: async () => 1, hdel: async () => 0, hexists: async () => 1}),
}));

/** A reissue of a 1983 record. Spotify has it under the reissue's year. */
const release = {
  ...{title: 'Elevator To Eden', year: 2012, master_id: 7, artists: [{name: 'Lives Of Angels (2)'}]},
  ...{genres: ['Electronic', 'Folk, World, & Country'], styles: ['New Wave']},
};
const onSpotify = {
  ...{
    id: 'A'.repeat(22),
    name: 'Elevator to Eden',
    album_type: 'album',
    images: [],
    artists: [{id: 'x', name: 'Lives of Angels'}],
  },
  ...{
    release_date: '2012-05-01',
    release_date_precision: 'day',
    external_urls: {spotify: 'https://open.spotify.com/album/A'},
  },
  tracks: {items: [{name: 'Golden Age'}], next: null},
};
let found: object[] = [];

beforeEach(() => {
  saved.length = 0;
  found = [{...onSpotify, id: 'B'.repeat(22), name: 'Another Record'}, onSpotify];
  for (const [name, value] of Object.entries({DISCOGS_TOKEN: 'x', ADMIN_SPOTIFY_USER_ID: 'owner'}))
    vi.stubEnv(name, value);
  for (const name of ['SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET']) vi.stubEnv(name, 'x');
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const {host, pathname} = new URL(input);
    if (pathname === '/releases/5') return Response.json(release);
    if (pathname === '/masters/7') return Response.json({year: 1983});
    if (host === 'accounts.spotify.com') return Response.json({access_token: 'app', expires_in: 3600});
    if (pathname === '/v1/me') {
      const owner = new Headers(init.headers).get('Authorization') === 'Bearer owner-token';
      return Response.json({id: owner ? 'owner' : 'visitor'});
    }
    if (pathname === '/v1/search') return Response.json({albums: {items: found}});
    if (pathname.startsWith('/v1/albums/')) return Response.json(onSpotify);
    if (host === 'musicbrainz.org') return Response.json({relations: [{artist: {id: 'm'}}], country: 'GB'});
    throw new Error(`A test tried to reach ${input}`);
  });
});

const place = (token: string, discogsId: unknown = 5) =>
  POST(
    new Request('https://rspin.test/api/suggest', {
      ...{method: 'POST', headers: {Authorization: `Bearer ${token}`}, body: JSON.stringify({discogsId})},
    }),
  );

it('puts a record of the owner on the timeline under its first year, once', async () => {
  const answer = await place('owner-token');
  expect(answer.status).toBe(201);
  expect(await answer.json()).toMatchObject({
    album: {
      ...{
        artist: 'Lives Of Angels',
        title: 'Elevator To Eden',
        year: 1983,
        date: '1983',
        scene: 'newwave',
        country: 'GB',
      },
      tags: [
        ['new wave', 100],
        ['electronic', 60],
      ],
      spotify: {id: onSpotify.id, tracks: ['Golden Age']},
    },
  });
  expect((await place('owner-token')).status).toBe(200);
  expect(saved).toHaveLength(1);
});

it('adds a record Spotify does not have, and finds one the timeline has under another name', async () => {
  found = [];
  expect(await (await place('owner-token')).json()).toMatchObject({album: {year: 1983, spotify: null}});
  saved.splice(0, 1, {...saved[0], title: 'Eden', spotify: {...saved[0].spotify!, id: onSpotify.id}});
  found = [onSpotify];
  expect(await (await place('owner-token')).json()).toMatchObject({album: {title: 'Eden'}});
  expect(saved).toHaveLength(1);
});

it('refuses visitors and anything that is not a record', async () => {
  expect((await place('visitor-token')).status).toBe(403);
  expect((await place('owner-token', '5')).status).toBe(400);
  expect(saved).toEqual([]);
});
