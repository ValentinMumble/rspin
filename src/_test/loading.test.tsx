// @vitest-environment jsdom
import {act, type ReactNode} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import * as api from '../api';
import {useInSteps} from '../useInSteps';

vi.mock('../api');

/** What the browser keeps. Node's own localStorage gets in the way of the test browser's. */
const kept = new Map<string, string>();
let root: Root | null = null;

async function open(page: ReactNode) {
  await act(async () => root?.unmount());
  root = createRoot(document.createElement('div'));
  await act(async () => root?.render(page));
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers({toFake: ['Date'], now: new Date('2026-12-16T12:00:00Z')});
  kept.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.useRealTimers();
});

describe('a long list', () => {
  it('comes a part at a time, and whole in the end', async () => {
    const sizes: number[] = [];
    const records = Array.from({length: 168}, (_, index) => index);
    function List() {
      const drawn = useInSteps(records);
      sizes.push(drawn.length);
      return null;
    }
    await open(<List />);
    expect(sizes[0]).toBeLessThan(60);
    expect(sizes.at(-1)).toBe(168);
  });
});

describe('prices', () => {
  /** Opens the page, as after a reload, and gives the price it shows. */
  async function visit() {
    vi.resetModules();
    const {useOffer} = await import('../offers');
    const seen: (number | null | undefined)[] = [];
    function Price() {
      const offer = useOffer('CAN', 'Tago Mago', 'vinyl');
      seen.push(offer ? offer.euros : offer);
      return null;
    }
    await open(<Price />);
    return seen;
  }

  it('are there at once at the next visit, and asked for again after half a day', async () => {
    const ask = vi.mocked(api.fetchOffer).mockResolvedValue({euros: 9, copies: 3, url: 'https://www.discogs.com/'});
    const first = await visit();
    expect([first[0], first.at(-1)]).toEqual([undefined, 9]);
    const second = await visit();
    expect(second[0]).toBe(9);
    expect(ask).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date('2026-12-17T01:00:00Z'));
    const third = await visit();
    expect(third[0]).toBeUndefined();
    expect(ask).toHaveBeenCalledTimes(2);
  });
});
