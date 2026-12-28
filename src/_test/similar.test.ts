import {describe, expect, it} from 'vitest';
import {becauseOf, bestRated, rankArtists, sortRow, type RowOrder, type Suggestion} from '../similar';
import type {Album} from '../types';

const suggestion = (title: string, from: string[], onTimeline = true): Suggestion => ({
  key: title,
  artist: 'Someone',
  title,
  year: 1970,
  cover: null,
  album: onTimeline ? ({title} as Album) : null,
  score: 1,
  from,
});
const titles = (suggestions: Suggestion[]) =>
  becauseOf(suggestions).map(({because, records}) => [because, ...records.map(({title}) => title)]);

describe('becauseOf', () => {
  const known = [
    suggestion('one', ['can', 'neu']),
    suggestion('two', ['neu', 'can']),
    suggestion('three', ['can']),
    suggestion('four', ['wire']),
  ];

  it('puts each suggestion once, under the wish that brings most of them', () => {
    expect(titles(known)).toEqual([
      ['can', 'one', 'two', 'three'],
      [null, 'four'],
    ]);
  });

  it('adds the late ones at the end, without moving the others', () => {
    expect(titles([suggestion('late', ['neu', 'can'], false), ...known, suggestion('later', ['wire'], false)])).toEqual(
      [
        ['can', 'one', 'two', 'three', 'late'],
        [null, 'four', 'later'],
      ],
    );
  });

  it('gives no row for no suggestion', () => {
    expect(titles([])).toEqual([]);
  });
});

describe('rankArtists', () => {
  const seed = (artist: string, rating?: number) => ({key: artist, artist, year: 1970, rating});
  const similar = new Map([
    ['Can', [{name: 'Neu!', match: 0.6}]],
    ['Wire', [{name: 'Magazine', match: 0.7}]],
  ]);
  const names = (seeds: ReturnType<typeof seed>[]) => rankArtists(seeds, similar).map(({name}) => name);

  it('puts what goes with a 5 star record before a slightly closer match with a 4 star one', () => {
    expect(names([seed('Can', 4), seed('Wire', 4)])).toEqual(['Magazine', 'Neu!']);
    expect(names([seed('Can', 5), seed('Wire', 4)])).toEqual(['Neu!', 'Magazine']);
  });
});

describe('sortRow', () => {
  const records = [
    {artist: 'Can', title: 'Unrated', year: null},
    {artist: 'Can', title: 'Few', year: 1975},
    {artist: 'Can', title: 'Good', year: 1973},
    {artist: 'Can', title: 'Best', year: 1971},
  ];
  const sorted = (order: RowOrder) =>
    sortRow(records, order, {'can|few': [5, 2], 'can|good': [4.2, 3000], 'can|best': [4.7, 3000]}).map(
      ({title}) => title,
    );

  it('keeps the row as it is, or goes by rating or year with the unknown ones last', () => {
    expect(sorted('suggested')).toEqual(['Unrated', 'Few', 'Good', 'Best']);
    expect(sorted('rating')).toEqual(['Best', 'Few', 'Good', 'Unrated']);
    expect(sorted('released')).toEqual(['Best', 'Good', 'Few', 'Unrated']);
  });
});

describe('bestRated', () => {
  const album = (artist: string, title: string) => ({artist, title}) as Album;
  const albums = [
    album('Can', 'Future Days'),
    album('Neu!', 'Neu!'),
    album('Neu!', 'Neu! 75'),
    album('Harmonia', 'Deluxe'),
    album('Faust', 'IV'),
    album('ABBA', 'Arrival'),
  ];
  const ratings: Record<string, [number, number]> = {
    'can|future days': [4.6, 3000],
    'neu|neu': [4.5, 4000],
    'neu|neu 75': [4.7, 4000],
    'harmonia|deluxe': [5, 2],
    'abba|arrival': [4.9, 9000],
    // The others of the timeline: the usual rating is about 4.4.
    ...Object.fromEntries(['one', 'two', 'three', 'four'].map(key => [key, [4, 100]])),
  };
  const similar = new Map([['Can', ['Neu!', 'Harmonia', 'Faust'].map(name => ({name, match: 0.5}))]]);
  const best = (skip = (_artist: string, _title: string) => false) =>
    bestRated([{key: 'can|tago mago', artist: 'Can', year: 1971}], similar, albums, ratings, skip, 10).map(
      ({title}) => title,
    );

  it('takes one per artist that goes with yours, and trusts many votes more than a few', () => {
    expect(best()).toEqual(['Neu! 75', 'Future Days', 'Deluxe']);
  });

  it('puts a closer artist before one rated a little higher', () => {
    const near = new Map([
      [
        'Can',
        [
          {name: 'Harmonia', match: 0.1},
          {name: 'Neu!', match: 1},
        ],
      ],
    ]);
    const rated: Record<string, [number, number]> = {'harmonia|deluxe': [4.7, 4000], 'neu|neu': [4.6, 4000]};
    const seeds = [{key: 'can|tago mago', artist: 'Can', year: 1971}];
    expect(bestRated(seeds, near, albums, rated, () => false, 10).map(({title}) => title)).toEqual(['Neu!', 'Deluxe']);
  });

  it('leaves out what you have', () => {
    expect(best((_artist, title) => title === 'Neu! 75')).not.toContain('Neu! 75');
    expect(best((_artist, title) => title === 'Neu! 75')).toContain('Neu!');
  });
});
