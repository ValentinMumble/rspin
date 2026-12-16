import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {Wish} from '../types';
import {addedOn, changed, finderOf, joined, ORDERS, wishedOn, wishKey, wishOf, without} from '../wishes';

const wish = (artist: string, title: string, rest: Partial<Wish> = {}): Wish => ({
  ...wishOf({artist, title, year: 1970, cover: null}),
  ...rest,
});

describe('finding a record', () => {
  it('has one key whatever the edition', () => {
    expect(wishKey('The Beatles', 'Abbey Road (Remastered)')).toBe(wishKey('Beatles', 'Abbey Road'));
  });

  it('knows an artist credited a little differently, but not another artist', () => {
    const find = finderOf([wish('Iggy and the Stooges', 'Raw Power'), wish('Weezer', 'Weezer')]);
    expect(find(wishKey('The Stooges', 'Raw Power'))?.artist).toBe('Iggy and the Stooges');
    expect(find(wishKey('Suicide', 'Raw Power'))).toBeUndefined();
  });
});

describe('vinyl and CD', () => {
  const both = wish('CAN', 'Tago Mago', {
    pressings: [
      {id: 1, medium: 'vinyl'},
      {id: 2, medium: 'cd'},
    ],
  });

  it('is wished on both when nothing is said', () => {
    expect(wishedOn(wish('CAN', 'Tago Mago'))).toEqual(['vinyl', 'cd']);
    expect(wishedOn(both)).toEqual(['vinyl', 'cd']);
  });

  it('adds one to the other', () => {
    const joint = joined(wish('CAN', 'Tago Mago', {mediums: ['cd']}), wish('CAN', 'Tago Mago', {mediums: ['vinyl']}));
    expect(wishedOn(joint)).toEqual(['cd', 'vinyl']);
  });

  it('takes one off and keeps the other, or takes all off', () => {
    expect(without(both, 'cd')).toMatchObject({mediums: ['vinyl'], pressings: [{id: 1, medium: 'vinyl'}]});
    expect(without(both, null)).toBeNull();
  });

  it("makes a change on Discogs' list, once even if the list already has it", () => {
    const added = {at: 0, on: true, wish: wish('CAN', 'Tago Mago', {pressings: [{id: 2, medium: 'cd'}]})};
    expect(changed([both], added)).toHaveLength(1);
    expect(changed([both], added)[0].pressings?.map(({id}) => id)).toEqual([1, 2]);
    expect(changed([both], {...added, on: false})[0].pressings).toEqual([{id: 1, medium: 'vinyl'}]);
    expect(changed([both], {at: 0, on: false, wish: both})).toEqual([]);
  });
});

describe('the day it was added', () => {
  const vinyl = wish('CAN', 'Tago Mago', {mediums: ['vinyl'], addedAt: '2025-07-02'});
  const both = joined(vinyl, wish('CAN', 'Tago Mago', {mediums: ['cd'], addedAt: '2026-12-16'}));

  it('is the one of the format that shows, or the last one', () => {
    expect(addedOn(both, 'vinyl').addedAt).toBe('2025-07-02');
    expect(addedOn(both, 'cd').addedAt).toBe('2026-12-16');
    expect(addedOn(both, 'any').addedAt).toBe('2026-12-16');
  });

  it('goes with the format that is taken off', () => {
    expect(addedOn(without(both, 'cd')!, 'any').addedAt).toBe('2025-07-02');
  });

  it("is the record's only day when it was kept before each format had its own", () => {
    expect(addedOn(wish('CAN', 'Tago Mago', {addedAt: '2025-07-02'}), 'cd').addedAt).toBe('2025-07-02');
  });
});

describe('sorting', () => {
  beforeEach(() => void vi.useFakeTimers({now: new Date(2026, 11, 16, 12)}));
  afterEach(() => void vi.useRealTimers());

  const sorted = (order: keyof typeof ORDERS, list: Wish[]) =>
    [...list].sort(ORDERS[order].compare).map(({artist, title}) => `${artist} ${title}`);

  it('files "The Velvet Underground" under V, and 10cc before the letters', () => {
    const list = [wish('Wire', 'Pink Flag'), wish('The Velvet Underground', 'Loaded'), wish('10cc', 'Sheet Music')];
    expect(sorted('artist', list)).toEqual(['10cc Sheet Music', 'The Velvet Underground Loaded', 'Wire Pink Flag']);
    expect(ORDERS.name.section(wish('CAN', '2300 Jackson'))).toBe('0-9');
  });

  it('puts records with no year last', () => {
    const list = [wish('A', 'None', {year: null}), wish('B', 'Late', {year: 1999}), wish('C', 'Early', {year: 1966})];
    expect(sorted('released', list)).toEqual(['C Early', 'B Late', 'A None']);
    expect(list.map(ORDERS.released.section)).toEqual(['No year', '1990s', '1960s']);
  });

  it('names the day a record was added', () => {
    const on = (month: number, day: number) =>
      ORDERS.added.section(wish('A', 'B', {addedAt: new Date(2026, month, day, 10).toISOString()}));
    expect([on(11, 16), on(11, 15), on(11, 11), on(10, 3)]).toEqual([
      'Today',
      'Yesterday',
      'Last 7 days',
      'November 2026',
    ]);
  });
});
