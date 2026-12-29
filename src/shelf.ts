import type {Album} from './types';

/*
 * What the Records view works out from the shelf: a mood per record, a record for tonight, the records whose birthday
 * is this week, and the record of the day.
 */

export type Mood = 'any' | 'calm' | 'loud';

export const MOODS: {key: Mood; label: string}[] = [
  {key: 'any', label: 'Any'},
  {key: 'calm', label: 'Calm'},
  {key: 'loud', label: 'Loud'},
];

const CALM = new Set([
  'ambient',
  'folk',
  'folk rock',
  'dream pop',
  'slowcore',
  'acoustic',
  'soft rock',
  'singer-songwriter',
  'chamber pop',
  'downtempo',
  'jazz',
  'sadcore',
  'mellow',
  'chillout',
  'country rock',
  'baroque pop',
]);

const LOUD = new Set([
  'punk',
  'punk rock',
  'hardcore',
  'hardcore punk',
  'hard rock',
  'metal',
  'heavy metal',
  'noise rock',
  'noise',
  'garage rock',
  'garage punk',
  'grunge',
  'post-hardcore',
  'shoegaze',
  'stoner rock',
  'thrash metal',
]);

/** Calm or loud from the record's tags, then from its scene. Records with neither are only in "Any". */
export function moodOf(album: Pick<Album, 'tags' | 'scene'>): Mood {
  let calm = 0;
  let loud = 0;
  for (const [tag, weight] of album.tags ?? []) {
    if (CALM.has(tag)) calm += weight;
    if (LOUD.has(tag)) loud += weight;
  }
  if (calm !== loud) return calm > loud ? 'calm' : 'loud';
  if (album.scene === 'hard' || album.scene === 'punk') return 'loud';
  if (album.scene === 'soft' || album.scene === 'dream') return 'calm';
  return 'any';
}

/** One of the records, never the one shown just before when there is another. */
export function pickOne<T>(records: T[], before: T | null, random = Math.random): T | null {
  const others = records.length > 1 ? records.filter(record => record !== before) : records;
  return others.length ? others[Math.floor(random() * others.length)] : null;
}

const DAY = 24 * 60 * 60 * 1000;

/** Days since 1 January 1970, in the visitor's time zone: the record of the day changes at their midnight. */
export const dayNumber = (today: Date) => Math.floor((today.getTime() - today.getTimezoneOffset() * 60 * 1000) / DAY);

/** The same record all day, another one tomorrow. */
export function ofTheDay<T>(records: T[], today: Date): T | null {
  if (records.length === 0) return null;
  // A large odd step goes round every record before coming back to one.
  return records[(dayNumber(today) * 7919) % records.length];
}

export interface Birthday<Dated = Album> {
  album: Dated;
  /** How old it is this year. */
  years: number;
  /** Days from today to its birthday, from -3 to 3. */
  inDays: number;
}

/** Records whose release day comes within three days of today, the closest first, then the oldest. */
export function birthdays<Dated extends {date: string}>(albums: Dated[], today: Date, spread = 3): Birthday<Dated>[] {
  const found: Birthday<Dated>[] = [];
  for (const album of albums) {
    const [year, month, day] = album.date.split('-').map(Number);
    if (!month || !day) continue;
    // Its birthday last year, this year and next year: the week can cross the new year.
    const inDays = [-1, 0, 1]
      .map(shift => {
        const birthday = new Date(today.getFullYear() + shift, month - 1, day);
        const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        return {shift, days: Math.round((birthday.getTime() - midnight.getTime()) / DAY)};
      })
      .find(({days}) => Math.abs(days) <= spread);
    if (!inDays) continue;
    found.push({album, years: today.getFullYear() + inDays.shift - year, inDays: inDays.days});
  }
  return found.sort((first, second) => Math.abs(first.inDays) - Math.abs(second.inDays) || second.years - first.years);
}

/** "today", "tomorrow", "in 2 days", "3 days ago" */
export function whenIs(inDays: number) {
  if (inDays === 0) return 'today';
  if (inDays === 1) return 'tomorrow';
  if (inDays === -1) return 'yesterday';
  return inDays > 0 ? `in ${inDays} days` : `${-inDays} days ago`;
}
