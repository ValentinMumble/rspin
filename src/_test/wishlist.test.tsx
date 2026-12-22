// @vitest-environment jsdom
import {act, useEffect} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import * as api from '../api';
import type {Format} from '../shops';
import type {Album, Medium, Wish} from '../types';
import {wishOf} from '../wishes';
import {useWishlist, type Wishlist} from '../wishlist';

vi.mock('../api');

const tago = wishOf({artist: 'CAN', title: 'Tago Mago', year: 1971, cover: null});
const neu = wishOf({artist: 'NEU!', title: 'NEU!', year: 1972, cover: null});
const NO_ALBUMS: Album[] = [];

/** The owner's Discogs account. `listed` is what its list still says: it is late on its own changes. */
const discogs = {
  wants: [] as Wish[],
  listed: null as Wish[] | null,
  calls: [] as string[],
  down: false,
  refuses: false,
};

/** What the browser keeps. Node's own localStorage gets in the way of the test browser's. */
const kept = new Map<string, string>();

let root: Root | null = null;

function Page({owner, format, show}: {owner: boolean; format: Format; show: (list: Wishlist) => void}) {
  const list = useWishlist(owner, NO_ALBUMS, format);
  useEffect(() => {
    show(list);
  });
  return null;
}

/** Opens the page, as after a reload: only what the browser keeps is left of the last visit. */
async function open({owner = true, format = 'any' as Format} = {}) {
  await act(async () => root?.unmount());
  const page = {} as {list: Wishlist};
  root = createRoot(document.createElement('div'));
  await act(async () => root?.render(<Page owner={owner} format={format} show={list => (page.list = list)} />));
  return page;
}

const tap = (page: {list: Wishlist}, wish: Wish, ...mediums: (Medium | undefined)[]) =>
  act(async () => {
    for (const medium of mediums) await act(async () => page.list.toggle(wish, medium));
  });

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers({toFake: ['Date'], now: new Date('2026-12-16T12:00:00Z')});
  kept.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });
  Object.assign(discogs, {wants: [], listed: null, calls: [], down: false, refuses: false});
  vi.mocked(api.fetchWishlist).mockImplementation(async () => {
    if (discogs.down) throw new Error('No connection to Rspin');
    return {wishes: discogs.listed ?? discogs.wants, plan: null};
  });
  vi.mocked(api.addWant).mockImplementation(async (wish, format) => {
    discogs.calls.push(`add ${wish.title} ${format}`);
    if (discogs.refuses) throw new Error('Discogs is busy');
    const medium = format ?? 'vinyl';
    const added = {
      ...wish,
      mediums: undefined,
      pressings: [{id: (wish === neu ? 10 : 20) + (medium === 'cd' ? 1 : 0), medium}],
    };
    discogs.wants = [...discogs.wants, added];
    return added;
  });
  vi.mocked(api.removeWants).mockImplementation(async ids => {
    discogs.calls.push(`remove ${ids.join()}`);
    if (discogs.refuses) throw new Error('Discogs is busy');
    discogs.wants = discogs.wants.filter(wish => !wish.pressings?.some(({id}) => ids.includes(id)));
    return {removed: ids.length};
  });
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.useRealTimers();
});

describe("the owner's, on Discogs", () => {
  it('adds on one format, then the other, then takes one off', async () => {
    const page = await open();
    await tap(page, tago, 'cd');
    expect(page.list.mediumsOf(tago.key)).toEqual(['cd']);
    await tap(page, tago, 'vinyl');
    expect(page.list.mediumsOf(tago.key).sort()).toEqual(['cd', 'vinyl']);
    await tap(page, tago, 'cd');
    expect(page.list.mediumsOf(tago.key)).toEqual(['vinyl']);
    expect(discogs.calls).toEqual(['add Tago Mago cd', 'add Tago Mago vinyl', 'remove 21']);
  });

  it('adds on the format the shops are searched for, when none is said', async () => {
    const page = await open({format: 'cd'});
    await tap(page, tago, undefined);
    expect(discogs.calls).toEqual(['add Tago Mago cd']);
  });

  it('takes a whole record off with every pressing of it, and no other record', async () => {
    const page = await open();
    await tap(page, tago, 'cd', 'vinyl');
    await tap(page, neu, 'vinyl');
    discogs.calls = [];
    await tap(page, tago, undefined);
    expect(discogs.calls).toEqual(['remove 21,20']);
    expect(page.list.wishes.map(({title}) => title)).toEqual(['NEU!']);
  });

  it('undoes what Discogs refuses, and says on which record', async () => {
    const page = await open();
    await tap(page, tago, 'vinyl');
    discogs.refuses = true;
    await tap(page, neu, 'cd');
    expect(page.list.has(neu.key)).toBe(false);
    expect(page.list.error).toEqual({key: neu.key, text: 'Discogs did not add NEU!: Discogs is busy'});
    await tap(page, tago, undefined);
    expect(page.list.mediumsOf(tago.key)).toEqual(['vinyl']);
  });

  it("keeps the last changes while Discogs' list is late, then trusts the list", async () => {
    discogs.listed = [];
    await tap(await open(), tago, 'cd');
    expect((await open()).list.mediumsOf(tago.key)).toEqual(['cd']);
    vi.setSystemTime(new Date('2026-12-16T12:03:00Z'));
    expect((await open()).list.wishes).toEqual([]);
  });

  it('shows the last list when Discogs is down, and sends the new stars at the next visit', async () => {
    await tap(await open(), neu, 'vinyl');
    discogs.down = true;
    const page = await open();
    expect(page.list.onDiscogs).toBe(false);
    expect(page.list.has(neu.key)).toBe(true);
    discogs.calls = [];
    await tap(page, tago, 'cd');
    expect(discogs.calls).toEqual([]);
    discogs.down = false;
    const next = await open();
    expect(discogs.calls).toEqual(['add Tago Mago cd']);
    expect(next.list.wishes).toHaveLength(2);
    discogs.calls = [];
    await open();
    expect(discogs.calls).toEqual([]);
  });
});

describe("a visitor's, in their browser", () => {
  it('never goes to Discogs, and is there at the next visit', async () => {
    const page = await open({owner: false});
    await tap(page, tago, 'cd');
    await tap(page, neu, undefined);
    await tap(page, neu, undefined);
    const next = await open({owner: false});
    expect(next.list.wishes.map(({title}) => title)).toEqual(['Tago Mago']);
    expect(next.list.mediumsOf(tago.key)).toEqual(['cd']);
    expect(api.fetchWishlist).not.toHaveBeenCalled();
    expect(discogs.calls).toEqual([]);
  });
});
