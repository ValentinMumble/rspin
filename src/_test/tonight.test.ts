import {describe, expect, it} from 'vitest';
import {isFullMoon, linksOf, pickOfTheDay, reasonOf, throwFor, type Matches} from '../tonight';
import type {Album, Owned} from '../types';

const albums = new Map<string, Album>();
const record = (key: string, album: Partial<Album> & {tracks?: string[]}, owned: Partial<Owned> = {}) => {
  const {tracks = [], ...rest} = album;
  const year = Number((rest.date ?? '2011').slice(0, 4));
  albums.set(key, {
    id: key,
    year,
    date: '2011',
    title: key,
    country: null,
    note: '',
    spotify: {tracks},
    ...rest,
  } as Album);
  return {key, artist: key, title: key, addedAt: null, ...owned} as Owned;
};
const friday = new Date(2026, 6, 17, 20);

describe('the record for tonight', () => {
  it('says what a record shares with today', () => {
    const records = [
      record('born today', {date: '1977-07-17'}),
      record('born on Sunday', {date: '1980-07-19'}),
      record('this month', {date: '1991-07-02'}),
      record('Blue Friday', {}),
      record('song', {tracks: ['Other', "Friday I'm in Love - 2006 Remaster"]}),
      record('joined', {}, {addedAt: '2016-07-16T10:00:00Z'}),
    ];
    const reasons = (kind: string) => [
      ...(linksOf(records, albums, friday).find(link => link.kind === kind)?.reasons ?? []),
    ];
    expect(reasons('birthday')).toEqual([
      ['born today', 'Came out 49 years ago today'],
      ['born on Sunday', 'Turns 46 on Sunday'],
    ]);
    expect(reasons('weekday')).toEqual([
      ['Blue Friday', 'It\'s Friday, and this is "Blue Friday"'],
      ['song', 'It\'s Friday, and "Friday I\'m in Love" is on it'],
    ]);
    expect(reasons('month')).toContainEqual(['this month', 'Came out in July 1991, 35 years ago']);
    expect(reasons('shelf birthday')).toEqual([['joined', 'On your shelf for 10 years this week']]);
  });

  it('keeps national days to their day, and names that only look like a season out', () => {
    const records = [record('Paris', {country: 'FR'}), record('Sun Ra EP', {}), record('Eternal Summer', {})];
    expect(reasonOf(linksOf(records, albums, new Date(2026, 6, 14)), 'Paris')).toBe(
      "It's Bastille Day, for a record from France",
    );
    const season = linksOf(records, albums, friday).find(({kind}) => kind === 'season');
    expect([...(season?.reasons.keys() ?? [])]).toEqual(['Eternal Summer']);
  });

  it('knows the musicians, the hour, the color of the day and the liked songs', () => {
    const spotify = (id: string, ...tracks: string[]) => ({artistIds: [id], tracks}) as unknown as Album['spotify'];
    const records = [
      record('Band', {artist: 'Band', spotify: spotify('band', 'One', 'Two', 'Three', 'Four')}),
      record('Solo', {spotify: spotify('solo', 'One Minute to Midnight')}),
      record('Blue', {}),
    ];
    const born: Matches['born'] = {
      band: [
        ['Ann', '1950-01-05', null, false],
        ['Bob', '1950-01-07', '1980-02-01', false],
      ],
      solo: [['Solo', '1981-01-02', null, true]],
    };
    const likes = new Map([['Solo', {songs: ['A', 'B', 'C'], artistLikes: 3}]]);
    const monday = new Date(2027, 0, 4, 23);
    const links = linksOf(records, albums, monday, {born, colors: {Blue: 'blue', Band: 'white'}}, likes);
    const reasons = (kind: string) => Object.fromEntries(links.find(link => link.kind === kind)?.reasons ?? []);
    expect(reasons('musician')).toEqual({Band: 'Ann of Band turns 77 tomorrow', Solo: 'Solo turned 46 on Saturday'});
    expect(reasons('hour')).toEqual({Solo: 'It\'s nearly midnight, and "One Minute to Midnight" is on it'});
    expect(reasons('color')).toEqual({
      Blue: 'A blue cover for a blue Monday',
      Band: "It's winter, and the cover is white as snow",
    });
    expect(reasons('liked')).toEqual({Solo: 'You liked "A" and 2 more on it'});
    expect(Object.keys(reasons('never liked'))).toEqual(['Band']);
    const bob = linksOf(records.slice(0, 1), albums, new Date(2027, 0, 7), {born, colors: {}});
    expect(reasonOf(bob, 'Band')).toBe('Bob of Band would turn 77 today');
  });

  it('knows the full moon', () => {
    expect(isFullMoon(new Date(2027, 0, 22))).toBe(true);
    expect(isFullMoon(new Date(2027, 0, 8))).toBe(false);
  });

  it('shows the closest link first, then goes round every record without the same one twice', () => {
    const records = [
      record('fact', {date: '1960'}),
      record('born today', {date: '1977-07-17'}),
      ...['a', 'b', 'c'].map(key => record(key, {})),
    ];
    const links = linksOf(records, albums, friday);
    expect(pickOfTheDay(links, records, friday)?.key).toBe('born today');
    const shown = new Set<string>();
    let before: {key: string | null; kind: string | null} = {key: null, kind: null};
    for (let turn = 0; turn < records.length; turn++) {
      const pick = throwFor(links, records, {...before, shown});
      expect(shown.has(pick!.key)).toBe(false);
      shown.add(pick!.key);
      before = pick!;
    }
    expect(throwFor(links, records, {...before, shown})?.key).not.toBe(before.key);
    expect(throwFor(links, records.slice(0, 1), {key: 'fact', kind: null, shown: new Set()})).toBeNull();
  });
});
