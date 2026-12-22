import {describe, expect, it} from 'vitest';
import {birthdays, moodOf, ofTheDay, pickOne, whenIs} from '../shelf';
import type {Album} from '../types';

const album = (id: string, date: string, rest: Partial<Album> = {}) => ({id, date, ...rest}) as Album;

describe('the shelf', () => {
  it('tells calm from loud by tags, then by scene', () => {
    expect(
      moodOf({
        tags: [
          ['ambient', 80],
          ['krautrock', 100],
        ],
        scene: 'prog',
      }),
    ).toBe('calm');
    expect(
      moodOf({
        tags: [
          ['punk', 90],
          ['folk', 20],
        ],
        scene: 'prog',
      }),
    ).toBe('loud');
    expect(moodOf({tags: [], scene: 'hard'})).toBe('loud');
    expect(moodOf({tags: [['krautrock', 100]], scene: 'prog'})).toBe('any');
  });

  it('finds the records whose birthday is within three days, across the new year', () => {
    const today = new Date(2026, 11, 30);
    const found = birthdays(
      [
        album('a', '1977-12-30'),
        album('b', '1980-01-02'),
        album('c', '1971-01-03'),
        album('d', '1977'),
        album('e', '1990-12-20'),
      ],
      today,
    );
    expect(found.map(({album: {id}, years, inDays}) => [id, years, inDays])).toEqual([
      ['a', 49, 0],
      ['b', 47, 3],
    ]);
    expect(whenIs(0)).toBe('today');
    expect(whenIs(-2)).toBe('2 days ago');
  });

  it('keeps the record of the day all day, and never picks the same one twice in a row', () => {
    const records = ['a', 'b', 'c', 'd'];
    expect(ofTheDay(records, new Date(2026, 11, 22, 8))).toBe(ofTheDay(records, new Date(2026, 11, 22, 23)));
    expect(ofTheDay([], new Date())).toBeNull();
    expect(pickOne(['a', 'b'], 'a', () => 0)).toBe('b');
    expect(pickOne(['a'], 'a', () => 0)).toBe('a');
  });
});
