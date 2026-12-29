import {countryName} from './countries';
import type {LikesByAlbum} from './likes';
import {birthdays, dayNumber, pickOne, whenIs} from './shelf';
import type {Album, Owned} from './types';

/*
 * Why a record is for tonight: something it shares with today (its birthday, a song named after the weekday or the
 * season, a country's national day), or a fact about it. All from what the page already knows, and matches.json.
 */

/** Written by scripts/build_matches.py, for the albums there were that day. */
export interface Matches {
  /** Musicians by Spotify artist id: name, birthday, day of death, and whether the artist is that one person. */
  born: Record<string, [name: string, born: string, died: string | null, alone: boolean][]>;
  /** The main color of the covers that have one, by album id. */
  colors: Record<string, string>;
}

export const NO_MATCHES: Matches = {born: {}, colors: {}};

let matches: Promise<Matches> | null = null;

/** Only fetched for the card that needs it. Without it, the other links still work. */
export function loadMatches() {
  matches ??= import('./matches.json').then(
    file => file.default as unknown as Matches,
    () => {
      matches = null;
      return NO_MATCHES;
    },
  );
  return matches;
}

/** One link between records and today. The dice picks a link first, then one of its records. */
export interface Link {
  kind: string;
  /** How often the dice goes for it, against the others. */
  weight: number;
  /** What to say about each record it holds, by record key. */
  reasons: Map<string, string>;
}

/** Its records change during the day: the day's record is never one of them. */
const HOUR = 'hour';

export interface Pick {
  key: string;
  kind: string | null;
  reason: string | null;
}

const DAY = 24 * 60 * 60 * 1000;

/** Names in English and French, as in the songs of the shelf. */
const WEEKDAYS: [string, RegExp][] = [
  ['Sunday', /\b(sunday|dimanche)s?\b/i],
  ['Monday', /\b(monday|lundi)s?\b/i],
  ['Tuesday', /\b(tuesday|mardi)s?\b/i],
  ['Wednesday', /\b(wednesday|mercredi)s?\b/i],
  ['Thursday', /\b(thursday|jeudi)s?\b/i],
  ['Friday', /\b(friday|vendredi)s?\b/i],
  ['Saturday', /\b(saturday|samedi)s?\b/i],
];

/** Not March, mars and May, which mean other things in songs. */
const MONTHS: (RegExp | null)[] = [
  /\b(january|janvier)\b/i,
  /\b(february|février)/i,
  null,
  /\b(april|avril)\b/i,
  /\bmai\b/i,
  /\b(june|juin)\b/i,
  /\b(july|juillet)\b/i,
  /\b(august|août)/i,
  /\b(september|septembre)\b/i,
  /\b(october|octobre)\b/i,
  /\b(november|novembre)\b/i,
  /\b(december|décembre)\b/i,
];

const SEASONS: [string, RegExp][] = [
  ['winter', /\b(winter|snow|ice|icy|frozen|cold|hiver|neige|froid)\b/i],
  ['spring', /\b(spring|printemps|blossom|flowers?|fleurs?)\b/i],
  ['summer', /\b(summer|sun(?! ra\b)|sunshine|sunny|beach|été|soleil|plage)(?![\p{L}'’])/iu],
  ['autumn', /\b(autumn|automne|rain|rainy|pluie|leaves)\b/i],
];

/** Days with their own songs: from the first day to the last, as month and day. */
const OCCASIONS: {from: number; to: number; say: string; words: RegExp}[] = [
  {from: 214, to: 214, say: "It's Valentine's Day", words: /\b(love|lovers?|heart|amour|c(?:œ|oe)ur)\b/i},
  {from: 621, to: 621, say: "It's World Music Day", words: /\b(music|musique|song|chanson|dance|danse)\b/i},
  {
    from: 1028,
    to: 1031,
    say: "It's Halloween",
    words: /\b(ghosts?|witch|monsters?|vampires?|devil|zombies?|halloween)\b/i,
  },
  {from: 1215, to: 1226, say: "It's Christmas time", words: /\b(christmas|noël|santa|bells|angels?)(?!\p{L})/iu},
  {from: 1229, to: 1231, say: 'The year ends', words: /\b(end|goodbye|farewell|fin|adieu|new year)\b/i},
  {
    from: 101,
    to: 105,
    say: 'The year begins',
    words: /\b(new(?! (?:york|orleans|jersey))|begin|beginning|nouveau|nouvelle)\b/i,
  },
];

/** National days that never move, as month and day. */
const NATIONAL_DAYS: Record<string, [number, string]> = {
  AT: [1026, "Austria's national day"],
  AU: [126, 'Australia Day'],
  BE: [721, "Belgium's national day"],
  BR: [907, "Brazil's Independence Day"],
  CA: [701, 'Canada Day'],
  CH: [801, "Switzerland's national day"],
  DE: [1003, "Germany's Unity Day"],
  DK: [605, "Denmark's Constitution Day"],
  ES: [1012, "Spain's national day"],
  FI: [1206, "Finland's Independence Day"],
  FR: [714, 'Bastille Day'],
  GH: [306, "Ghana's Independence Day"],
  IE: [317, "St Patrick's Day"],
  IT: [602, "Italy's Republic Day"],
  NL: [427, "King's Day in the Netherlands"],
  NO: [517, "Norway's Constitution Day"],
  SE: [606, "Sweden's national day"],
  US: [704, 'the Fourth of July'],
};

/** What the hour is called, and the songs that go with it. */
function hourOf(hour: number): [string, RegExp] | null {
  if (hour >= 5 && hour < 11) return ["It's morning", /\b(morning|matin|dawn|sunrise|wake|breakfast)\b/i];
  if (hour >= 18 && hour < 21) return ["It's evening", /\b(evening|sunset|twilight|soir|soirée)(?!\p{L})/iu];
  if (hour < 5 || hour >= 21) {
    const say = hour < 5 ? "It's past midnight" : hour === 23 ? "It's nearly midnight" : "It's late";
    return [say, /\b(midnight|late|nights?|nite|nuits?|notte|sleep|sleeping|dreams?|dreaming|minuit)\b/i];
  }
  return null;
}

/** Covers that go with the day by their color: from the first day to the last, as month and day. */
const COLOR_DAYS: {from: number; to: number; colors: Record<string, string>}[] = [
  {
    from: 214,
    to: 214,
    colors: {red: "It's Valentine's Day, and the cover is red", pink: "It's Valentine's Day, and the cover is pink"},
  },
  {from: 317, to: 317, colors: {green: "It's St Patrick's Day, and the cover is green"}},
  {from: 427, to: 427, colors: {orange: "It's King's Day, and the cover is orange"}},
  {
    from: 1025,
    to: 1031,
    colors: {
      orange: "It's nearly Halloween, and the cover is orange as a pumpkin",
      black: "It's nearly Halloween, and the cover is black as the night",
    },
  },
  {
    from: 1215,
    to: 1226,
    colors: {red: "It's Christmas time, and the cover is red", green: "It's Christmas time, and the cover is green"},
  },
];

const COLOR_SEASONS: Record<string, Record<string, string>> = {
  winter: {white: "It's winter, and the cover is white as snow"},
  spring: {pink: "It's spring, and the cover is pink as the blossom", green: "It's spring, and the cover is green"},
  summer: {
    blue: "It's summer, and the cover is blue as the sea",
    yellow: "It's summer, and the cover is yellow as the sun",
  },
  autumn: {
    orange: "It's autumn, and the cover has the color of the leaves",
    red: "It's autumn, and the cover is red as the leaves",
  },
};

/** Monday's color comes from the song. */
const colorsOf = (date: number, weekday: string, season: string): Record<string, string> => ({
  ...COLOR_SEASONS[season],
  ...(weekday === 'Monday' && {blue: 'A blue cover for a blue Monday'}),
  ...COLOR_DAYS.find(({from, to}) => date >= from && date <= to)?.colors,
});

const ROUND_AGES = new Set([10, 20, 25, 30, 40, 50, 60, 70]);

const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const MOON_MONTH = 29.530588 * DAY;

/** The evening is within a day of the full moon, near enough for a song. */
export function isFullMoon(today: Date) {
  const evening = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 22).getTime();
  const age = (evening - NEW_MOON) % MOON_MONTH;
  return Math.abs(age - MOON_MONTH / 2) < DAY;
}

/** Spotify adds "- 2009 Remaster", "(feat. ...)" and "(Viby Remix)" to song names. */
const songName = (track: string) => track.replace(/ - .*$/, '').replace(/ [([][^)\]]*[)\]]$/, '');

/** A medley's name is a paragraph. */
const LONGEST_NAME = 60;

const placeName = (country: string) => {
  const name = countryName(country);
  return /^(United|Netherlands|Czech Republic|Philippines)/.test(name) ? `the ${name}` : name;
};

/** What to say when the album's name, or one of its songs, has one of the words. */
function named({title, spotify}: Album, words: RegExp, say: string) {
  if (words.test(title)) return `${say}, and this is "${title}"`;
  const song = spotify?.tracks.map(songName).find(name => name.length <= LONGEST_NAME && words.test(name));
  return song ? `${say}, and "${song}" is on it` : null;
}

const yearsOf = (count: number) => `${count} ${count === 1 ? 'year' : 'years'}`;

/** "today", "yesterday", "on Friday" */
const dayOf = (inDays: number, today: Date) =>
  Math.abs(inDays) <= 1 ? whenIs(inDays) : `on ${WEEKDAYS[(today.getDay() + inDays + 7) % 7][0]}`;

/** "Came out 49 years ago today", "Turns 43 on Friday" */
function birthdayOf(years: number, inDays: number, today: Date) {
  if (inDays === 0) return `Came out ${yearsOf(years)} ago today`;
  return `${inDays > 0 ? 'Turns' : 'Turned'} ${years} ${dayOf(inDays, today)}`;
}

/** The musician of an album whose birthday is the closest: "Jimmy Page of Led Zeppelin turns 83 on Saturday" */
function musicianOf({artist, spotify}: Album, born: Matches['born'], today: Date) {
  const people = (spotify?.artistIds ?? []).flatMap(id => born[id] ?? []);
  const [next] = birthdays(
    people.map(person => ({date: person[1], person})),
    today,
  );
  if (!next || next.years < 1) return null;
  const {album, years, inDays} = next;
  const [name, , died, alone] = album.person;
  const who = alone || spotify?.artistIds.length !== 1 ? name : `${name} of ${artist}`;
  const turns = died ? (inDays < 0 ? 'would have turned' : 'would turn') : inDays < 0 ? 'turned' : 'turns';
  return `${who} ${turns} ${years} ${dayOf(inDays, today)}`;
}

function likedOn({id}: Album, likes: LikesByAlbum) {
  const songs = likes.get(id)?.songs ?? [];
  if (songs.length > 1) return `You liked "${songs[0]}" and ${songs.length - 1} more on it`;
  return songs.length === 1 ? `You liked "${songs[0]}", and it is on this one` : null;
}

/** Not said of singles. */
const neverLiked = ({id, spotify}: Album, likes: LikesByAlbum) =>
  spotify && spotify.tracks.length > 3 && !likes.get(id)?.songs.length
    ? 'You own it but never liked a song on it: another go?'
    : null;

/** The keys with a value no other has, like the only record from Norway. */
function alone<Value>(values: [string, Value | null][]) {
  const holders = new Map<Value, string | null>();
  for (const [key, value] of values) {
    if (value !== null) holders.set(value, holders.has(value) ? null : key);
  }
  return [...holders].flatMap(([value, key]) => (key === null ? [] : [[key, value] as const]));
}

function facts(records: Owned[], albumOf: (record: Owned) => Album | undefined) {
  const said = new Map<string, string>();
  const say = (key: string | undefined, reason: string) => {
    if (key && !said.has(key)) said.set(key, reason);
  };
  const dated = records.flatMap(record => {
    const year = albumOf(record)?.year;
    return year ? [{key: record.key, year}] : [];
  });
  dated.sort((first, second) => first.year - second.year);
  if (dated.length > 1 && dated[0].year < dated[1].year) {
    say(dated[0].key, `The oldest record on your shelf, from ${dated[0].year}`);
  }
  const added = records.filter(({addedAt}) => addedAt).sort((a, b) => b.addedAt!.localeCompare(a.addedAt!));
  say(added[0]?.key, 'The latest to join your shelf');
  const countries = records.map((record): [string, string | null] => [record.key, albumOf(record)?.country ?? null]);
  for (const [key, country] of alone(countries)) say(key, `Your only record from ${placeName(country)}`);
  const years = dated.map(({key, year}): [string, number] => [key, year]);
  for (const [key, year] of alone(years)) say(key, `Your only record from ${year}`);
  for (const {key, rating} of records) if (rating === 5) say(key, 'You gave it five stars');
  const byArtist = new Map<string, number>();
  for (const {artist} of records) byArtist.set(artist, (byArtist.get(artist) ?? 0) + 1);
  for (const {key, artist} of records) {
    const count = byArtist.get(artist) ?? 0;
    if (artist !== 'Various' && count >= 4) say(key, `One of your ${count} records by ${artist}`);
  }
  return said;
}

/** Every link between the shelf and today, the closest to today first. */
export function linksOf(
  records: Owned[],
  byKey: ReadonlyMap<string, Album>,
  today: Date,
  {born, colors}: Matches = NO_MATCHES,
  likes: LikesByAlbum | null = null,
): Link[] {
  const albumOf = ({key}: Owned) => byKey.get(key);
  /** The records with something to say, from their album on the timeline. */
  const each = (reasonOf: (album: Album, record: Owned) => string | null | undefined) =>
    new Map(
      records.flatMap(record => {
        const album = albumOf(record);
        const reason = album && reasonOf(album, record);
        return reason ? [[record.key, reason] as const] : [];
      }),
    );
  const month = today.getMonth();
  const date = (month + 1) * 100 + today.getDate();
  const thisYear = today.getFullYear();
  const known = records.flatMap(record => albumOf(record) ?? []);
  const anniversaries = new Map(birthdays(known, today).map(birthday => [birthday.album.id, birthday]));
  const [weekday, weekdayWords] = WEEKDAYS[today.getDay()];
  const [season, seasonWords] = SEASONS[Math.floor(((month + 1) % 12) / 3)];
  const monthName = today.toLocaleDateString('en-GB', {month: 'long'});
  const monthWords = MONTHS[month];
  const occasion = OCCASIONS.find(({from, to}) => date >= from && date <= to);
  const hour = hourOf(today.getHours());
  const colorsNow = colorsOf(date, weekday, season);

  const links: Link[] = [
    {
      kind: 'birthday',
      weight: 10,
      reasons: each(({id}) => {
        const birthday = anniversaries.get(id);
        return birthday && birthday.years > 0 ? birthdayOf(birthday.years, birthday.inDays, today) : null;
      }),
    },
    {kind: 'musician', weight: 9, reasons: each(album => musicianOf(album, born, today))},
    {
      kind: 'national day',
      weight: 9,
      reasons: each(({country}) => {
        const [day, name] = NATIONAL_DAYS[country ?? ''] ?? [];
        return country && day === date ? `It's ${name}, for a record from ${placeName(country)}` : null;
      }),
    },
    {
      kind: 'occasion',
      weight: 8,
      reasons: each(album => occasion && named(album, occasion.words, occasion.say)),
    },
    {
      kind: 'full moon',
      weight: 8,
      reasons: isFullMoon(today) ? each(album => named(album, /\b(moon|lune|luna)\b/i, 'The moon is full')) : new Map(),
    },
    {
      kind: 'weekday',
      weight: 8,
      reasons: each(album => named(album, weekdayWords, `It's ${weekday}`)),
    },
    {kind: HOUR, weight: 6, reasons: each(album => hour && named(album, hour[1], hour[0]))},
    {
      kind: 'season',
      weight: 6,
      reasons: each(
        album =>
          (monthWords && named(album, monthWords, `It's ${monthName}`)) ?? named(album, seasonWords, `It's ${season}`),
      ),
    },
    {
      kind: 'shelf birthday',
      weight: 5,
      reasons: new Map(
        records.flatMap(({key, addedAt}) => {
          if (!addedAt) return [];
          const joined = new Date(addedAt);
          const years = thisYear - joined.getFullYear();
          const day = new Date(thisYear, joined.getMonth(), joined.getDate());
          const away = Math.abs(dayNumber(day) - dayNumber(today));
          return years > 0 && away <= 3 ? [[key, `On your shelf for ${yearsOf(years)} this week`] as const] : [];
        }),
      ),
    },
    {
      kind: 'month',
      weight: 5,
      reasons: each(({year, date: released}) =>
        year < thisYear && Number(released.slice(5, 7)) === month + 1
          ? `Came out in ${monthName} ${year}, ${yearsOf(thisYear - year)} ago`
          : null,
      ),
    },
    {kind: 'color', weight: 4, reasons: each(({id}) => colorsNow[colors[id]])},
    {
      kind: 'round age',
      weight: 4,
      reasons: each(({year}) => (ROUND_AGES.has(thisYear - year) ? `${thisYear - year} years old this year` : null)),
    },
    {kind: 'fact', weight: 4, reasons: facts(records, albumOf)},
    {kind: 'liked', weight: 4, reasons: each(album => likes && likedOn(album, likes))},
    {kind: 'note', weight: 3, reasons: each(({note}) => note)},
    {kind: 'never liked', weight: 2, reasons: each(album => likes && neverLiked(album, likes))},
  ];
  return links.filter(({reasons}) => reasons.size > 0);
}

/** What to say about a record: its closest link to today. */
export const reasonOf = (links: Link[], key: string) =>
  links.find(({reasons}) => reasons.has(key))?.reasons.get(key) ?? null;

/** The links that belong to this very day; they take turns for the day's record. */
const CLOSE = 8;

/** The day's record: the same until midnight, from one of the close links the candidates have, else the next one. */
export function pickOfTheDay(links: Link[], candidates: Owned[], today: Date): Pick | null {
  if (candidates.length === 0) return null;
  const keys = candidates.map(({key}) => key);
  const theirs = links.filter(({kind, reasons}) => kind !== HOUR && keys.some(key => reasons.has(key)));
  const close = theirs.filter(({weight}) => weight >= CLOSE);
  const link = close.length > 0 ? close[dayNumber(today) % close.length] : theirs[0];
  const held = link ? keys.filter(key => link.reasons.has(key)) : keys;
  const key = held[(dayNumber(today) * 7919) % held.length];
  return {key, kind: link?.kind ?? null, reason: link?.reasons.get(key) ?? null};
}

/** A throw of the dice: a link other than the last one's, then a record of it not shown yet. */
export function throwFor(
  links: Link[],
  candidates: Owned[],
  before: {key: string | null; kind: string | null; shown: ReadonlySet<string>},
  random = Math.random,
): Pick | null {
  const others = candidates.map(({key}) => key).filter(key => key !== before.key);
  if (others.length === 0) return null;
  const unseen = others.filter(key => !before.shown.has(key));
  const keys = unseen.length > 0 ? unseen : others;
  const open = links.flatMap(link => {
    const held = keys.filter(key => link.reasons.has(key));
    return held.length > 0 ? [{link, held}] : [];
  });
  const changed = open.filter(({link}) => link.kind !== before.kind);
  const choices = changed.length > 0 ? changed : open;
  let left = random() * choices.reduce((sum, {link}) => sum + link.weight, 0);
  const choice = choices.find(({link}) => (left -= link.weight) < 0) ?? choices.at(-1);
  const key = pickOne(choice?.held ?? keys, null, random);
  if (key === null) return null;
  return {key, kind: choice?.link.kind ?? null, reason: choice?.link.reasons.get(key) ?? null};
}
