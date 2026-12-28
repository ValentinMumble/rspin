// @vitest-environment jsdom
import {act, useEffect, useState} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import * as api from '../api';
import type {Album, Owned, Wish} from '../types';
import {usePlacing, type PlacedOf} from '../usePlacing';

vi.mock('../api');

const album = (artist: string, title: string) => ({id: title, artist, title, year: 1980}) as Album;
const base = {year: 1980, cover: null, addedAt: '2026-12-01T00:00:00Z'};
const owned = [
  {
    ...base,
    key: 'can|tago mago',
    artist: 'CAN',
    title: 'Tago Mago',
    mediums: ['vinyl'],
    copies: [{id: 1, instance: 1, folder: 1}],
  },
  {
    ...base,
    key: 'deux|decadence',
    artist: 'Deux',
    title: 'Decadence',
    mediums: ['vinyl'],
    copies: [{id: 2, instance: 2, folder: 1}],
  },
] as Owned[];
const wished = [
  {
    ...base,
    key: 'dire straits|love over gold',
    artist: 'Dire Straits',
    title: 'Love Over Gold',
    pressings: [{id: 3, medium: 'cd'}],
  },
  // Still on its way to Discogs.
  {...base, key: 'neu|neu', artist: 'NEU!', title: 'NEU!', pressings: []},
] as Wish[];

let root: Root;
let placedOf: PlacedOf;
let albums: Album[];
const kept = new Map<string, string>();

function Page({ready}: {ready: boolean}) {
  const [all, setAll] = useState([album('CAN', 'Tago Mago')]);
  const [publish] = useState(() => (one: Album) => setAll(current => [...current, one]));
  const of = usePlacing(ready, all, owned, wished, publish);
  useEffect(() => {
    placedOf = of;
    albums = all;
  });
  return null;
}
const open = (ready: boolean) => act(async () => root.render(<Page ready={ready} />));

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  kept.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  vi.mocked(api.placeRecord)
    .mockReset()
    .mockImplementation(async id => (id === 2 ? album('Deux', 'Decadence') : album('Dire Straits', 'Love Over Gold')));
  root = createRoot(document.createElement('div'));
});
afterEach(() => act(async () => root.unmount()));

it('waits for the owner and the whole timeline', async () => {
  await open(false);
  expect(api.placeRecord).not.toHaveBeenCalled();
});

it('puts the missing records on the timeline, each once', async () => {
  await open(true);
  await open(true);
  expect(vi.mocked(api.placeRecord).mock.calls).toEqual([[2], [3]]);
  expect(albums.map(({title}) => title)).toEqual(['Tago Mago', 'Decadence', 'Love Over Gold']);
  expect(placedOf('dire straits|love over gold')?.album?.title).toBe('Love Over Gold');
  expect(placedOf('can|tago mago')).toBeUndefined();
});

it('says why one is refused, goes on, and does not ask again during the visit', async () => {
  vi.mocked(api.placeRecord).mockRejectedValueOnce(new Error('Discogs is busy'));
  await open(true);
  expect(placedOf('deux|decadence')).toEqual({error: 'Discogs is busy'});
  expect(albums).toHaveLength(2);
  expect(api.placeRecord).toHaveBeenCalledTimes(2);
});

it('asks once only for a record the timeline has under another name', async () => {
  vi.mocked(api.placeRecord).mockResolvedValue(album('Someone', 'Else'));
  await open(true);
  await act(async () => root.unmount());
  root = createRoot(document.createElement('div'));
  await open(true);
  expect(api.placeRecord).toHaveBeenCalledTimes(2);
});
