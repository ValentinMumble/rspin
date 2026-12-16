// @vitest-environment jsdom
import {act, useEffect} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import * as api from '../api';
import {useCollection, type Collection} from '../owned';
import type {Owned} from '../types';

vi.mock('../api');

const record = (title: string, ...mediums: Owned['mediums']): Owned => ({
  key: `the strokes|${title.toLowerCase()}`,
  artist: 'The Strokes',
  title,
  year: 2020,
  cover: null,
  mediums,
  addedAt: null,
});
const roomOnFire = record('Room On Fire', 'vinyl');
const newAbnormal = record('The New Abnormal', 'cd');

let root: Root;
let shown: Collection;

function Page() {
  const collection = useCollection(true);
  useEffect(() => {
    shown = collection;
  });
  return null;
}

const click = () => act(async () => shown.refresh());
const minutes = (count: number) => act(async () => vi.advanceTimersByTimeAsync(count * 60_000));

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('localStorage', {getItem: () => null, setItem: () => {}, removeItem: () => {}});
  vi.useFakeTimers();
  vi.mocked(api.fetchOwned).mockReset().mockResolvedValue([roomOnFire]);
  root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Page />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});

it('looks again by itself while Discogs is late on a new record, then says which one', async () => {
  await click();
  expect(shown.news).toContain('Nothing new yet');
  vi.mocked(api.fetchOwned).mockResolvedValue([roomOnFire, newAbnormal]);
  await minutes(1);
  expect(shown.news).toBe('New: The New Abnormal.');
  expect(shown.records).toHaveLength(2);
  const asked = vi.mocked(api.fetchOwned).mock.calls.length;
  await minutes(10);
  expect(vi.mocked(api.fetchOwned).mock.calls.length).toBe(asked);
});

it('sees a record owned on one more format', async () => {
  vi.mocked(api.fetchOwned).mockResolvedValue([record('Room On Fire', 'vinyl', 'cd')]);
  await click();
  expect(shown.news).toBe('New: Room On Fire.');
});

it('looks once more and stops, and a second click starts over', async () => {
  await click();
  await click();
  await minutes(10);
  expect(shown.news).toBe('Nothing new on Discogs.');
  // At the start, the first click, the second one and its other look.
  expect(api.fetchOwned).toHaveBeenCalledTimes(4);
});
