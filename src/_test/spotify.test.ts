import {beforeEach, expect, it, vi} from 'vitest';
import {cachedLikedTracks, fetchLikedTracks, isLoggedIn} from '../spotify';

const LIKED = [
  {id: 'song', name: 'Hero', artistIds: ['neu'], album: {id: 'neu75', name: "NEU! '75", artistIds: ['neu']}},
];

/** What the browser keeps. Node's own localStorage gets in the way of the test browser's. */
const kept = new Map<string, string>();

/** A login from more than an hour ago: it has to be renewed before anything is read. */
beforeEach(() => {
  const token = {accessToken: 'old', refreshToken: 'renew', expiresAt: Date.now() - 1000};
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  });
  localStorage.setItem('retrospin.spotify.token', JSON.stringify(token));
  localStorage.setItem('retrospin.spotify.likes', JSON.stringify(LIKED));
});

const offline = async () => {
  throw new TypeError('Failed to fetch');
};
const answering = (status: number) => async () => new Response('{}', {status});

it.each([
  ['with no connection', offline, 'No connection to Spotify'],
  ['while Spotify is down', answering(503), 'Spotify answered 503'],
])('keeps the login and the likes %s', async (_when, fetching, message) => {
  vi.stubGlobal('fetch', fetching);
  await expect(fetchLikedTracks()).rejects.toThrow(message);
  expect(isLoggedIn()).toBe(true);
  expect(cachedLikedTracks()).toEqual(LIKED);
});

it('forgets both when Spotify refuses the login', async () => {
  vi.stubGlobal('fetch', answering(400));
  await expect(fetchLikedTracks()).rejects.toThrow('Your Spotify session ended, connect again');
  expect(isLoggedIn()).toBe(false);
  expect(cachedLikedTracks()).toBeNull();
});
