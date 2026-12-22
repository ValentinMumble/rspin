import {describe, expect, it} from 'vitest';
import {becauseOf, type Suggestion} from '../similar';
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
