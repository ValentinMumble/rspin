import {useEffect, useMemo, useState, type CSSProperties} from 'react';
import {fetchCollectionValue} from '../api';
import {mediumNames} from '../owned';
import {normalize} from '../likes';
import {birthdays, moodOf, MOODS, pickOne, whenIs, type Mood} from '../shelf';
import {artistKeys, loadSimilar} from '../similar';
import {linksOf, loadMatches, pickOfTheDay, reasonOf, throwFor, type Matches, type Pick as Picked} from '../tonight';
import type {CollectionValue, Owned} from '../types';
import {wishKey} from '../wishes';
import {Cover} from './Cover';
import type {WithRecords} from './RecordsView';
import {Die, RollingCover, type Roll} from './RollingCover';

const euros = new Intl.NumberFormat('en-IE', {style: 'currency', currency: 'EUR', maximumFractionDigits: 0});

const FACES = [1, 2, 3, 4, 5, 6];

/** Off for visitors who asked for less motion: without its animation a throw would never end. */
const canRoll = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface TonightProps {
  records: Owned[];
  /** The record picked by hand, or null for the day's. */
  pickedKey: string | null;
  onPick: (key: string | null) => void;
}

/** Beside the shelf: a record for tonight with others that go with it, the records whose birthday is this week, and what the shelf is worth. */
export function ShelfCards(props: WithRecords & TonightProps) {
  return (
    <aside className="shelf-cards" aria-label="From your shelf">
      <Tonight {...props} />
      <ThisWeek {...props} />
      {props.owner && <ShelfValue />}
    </aside>
  );
}

/** The time now, read again when the page comes back an hour or more later: on a phone it stays open for days. */
function useHour() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const look = () => {
      const time = new Date();
      if (!document.hidden)
        setNow(before =>
          time.toDateString() + time.getHours() === before.toDateString() + before.getHours() ? before : time,
        );
    };
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);
  return now;
}

/** A record to play tonight and why, picked again with the dice, calm or loud from its tags. */
function Tonight({records, pickedKey, onPick, byKey, likes, owner, onOpen, onSuggest}: WithRecords & TonightProps) {
  const today = useHour();
  const [matches, setMatches] = useState<Matches | null>(null);
  useEffect(() => {
    void loadMatches().then(setMatches);
  }, []);
  const [mood, setMood] = useState<Mood>('any');
  const [face, setFace] = useState(3);
  /** The last throw, and whether it is still rolling. */
  const [roll, setRoll] = useState<Roll | null>(null);
  const [rolling, setRolling] = useState(false);
  const candidates = useMemo(
    () =>
      mood === 'any'
        ? records
        : records.filter(record => {
            const album = byKey.get(record.key);
            return album && moodOf(album) === mood;
          }),
    [records, byKey, mood],
  );
  const links = useMemo(
    () => (matches ? linksOf(records, byKey, today, matches, likes) : []),
    [records, byKey, today, matches, likes],
  );
  const ofTheDay = useMemo(() => pickOfTheDay(links, candidates, today), [links, candidates, today]);
  /** What the dice said last, and the records it showed: it goes round the shelf before one comes back. */
  const [last, setLast] = useState<Picked | null>(null);
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const now =
    pickedKey === null
      ? matches && ofTheDay
      : last?.key === pickedKey
        ? last
        : {key: pickedKey, reason: reasonOf(links, pickedKey)};
  const picked = records.find(({key}) => key === now?.key) ?? null;
  const album = picked && byKey.get(picked.key);
  /** When it came out: Discogs gives the year of the pressing. */
  const year = album?.year ?? picked?.year;
  const thrown = rolling && roll?.to === picked?.key ? roll : null;
  const smallOf = (record: Owned) => byKey.get(record.key)?.spotify?.coverSmall ?? record.cover;
  const open = (record: Owned) => {
    const known = byKey.get(record.key);
    if (known) onOpen(known.id);
    else onSuggest(`${record.artist} ${record.title}`);
  };
  const throwDice = () => {
    const before = pickedKey === null ? ofTheDay : last;
    const pick = throwFor(links, candidates, {key: picked?.key ?? null, kind: before?.kind ?? null, shown});
    const next = records.find(({key}) => key === pick?.key);
    if (!pick || !next) return;
    setLast(pick);
    setShown(keys => new Set(candidates.every(({key}) => keys.has(key)) ? [pick.key] : [...keys, pick.key]));
    onPick(pick.key);
    if (!canRoll()) return;
    setFace(pickOne(FACES, face) ?? face);
    const others = Array.from({length: 4}, () => pickOne(candidates, next));
    const sides = [picked, ...others].map(record => record && smallOf(record));
    setRoll({id: (roll?.id ?? 0) + 1, to: next.key, sides});
    setRolling(true);
  };

  return (
    <section className={`shelf-card${thrown ? ' is-rolling' : ''}`}>
      <div className="shelf-card-top">
        <h3>Tonight</h3>
        <button
          type="button"
          className="dice"
          aria-label="Pick another record"
          title="Pick another record"
          disabled={candidates.length < 2}
          onClick={throwDice}
        >
          <Die face={face} roll={roll?.id ?? 0} />
        </button>
      </div>
      {picked ? (
        <button
          type="button"
          className="shelf-pick"
          onClick={() => open(picked)}
          title={album ? `Open ${picked.title}` : `${owner ? 'Add' : 'Suggest'} ${picked.title}`}
        >
          <RollingCover
            key={`${roll?.id} ${picked.key}`}
            src={album?.spotify?.cover ?? picked.cover}
            small={smallOf(picked)}
            title={picked.title}
            roll={thrown}
            onLanded={() => setRolling(false)}
          />
          <span key={picked.key} className="shelf-pick-name">
            <b>{picked.title}</b>
            <span className="genre-album-meta">
              {picked.artist}
              {year && ` · ${year}`}
              {picked.mediums.length > 0 && ` · ${mediumNames(picked.mediums)}`}
            </span>
            {now?.reason && <span className="pick-why">{now.reason}</span>}
          </span>
        </button>
      ) : matches ? (
        <p className="field-hint">No {mood} record on the timeline yet.</p>
      ) : (
        <span className="roll-stage" />
      )}
      <div className="moods" role="group" aria-label="Mood">
        {MOODS.map(({key, label}) => (
          <button
            key={key}
            type="button"
            aria-pressed={mood === key}
            onClick={() => {
              setMood(key);
              onPick(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {picked && <GoesWith seed={picked} records={records} byKey={byKey} onOpen={open} />}
    </section>
  );
}

/** Up to four of your records to play after this one: by similar artists, then of the same scene. */
function GoesWith({
  seed,
  records,
  byKey,
  onOpen,
}: Pick<WithRecords, 'byKey'> & {seed: Owned; records: Owned[]; onOpen: (record: Owned) => void}) {
  const [found, setFound] = useState<{seed: string; records: Owned[]} | null>(null);
  useEffect(() => {
    let wanted = true;
    const find = async () => {
      const similar = (await loadSimilar([seed.artist])).get(seed.artist) ?? [];
      const rank = new Map(similar.map(({name}, index) => [normalize(name), index]));
      const rankOf = (artist: string) => Math.min(...[...artistKeys(artist)].map(key => rank.get(key) ?? Infinity));
      const others = records.filter(record => record.key !== seed.key);
      const close = others
        .filter(record => Number.isFinite(rankOf(record.artist)))
        .sort((first, second) => rankOf(first.artist) - rankOf(second.artist));
      // Too few by similar artists: the ones of the same scene, the closest years first.
      const scene = byKey.get(seed.key)?.scene;
      const apart = (record: Owned) => Math.abs((record.year ?? 0) - (seed.year ?? 0));
      const near = others
        .filter(record => !close.includes(record) && scene && byKey.get(record.key)?.scene === scene)
        .sort((first, second) => apart(first) - apart(second));
      if (wanted) setFound({seed: seed.key, records: [...close, ...near].slice(0, 4)});
    };
    find().catch(() => wanted && setFound({seed: seed.key, records: []}));
    return () => {
      wanted = false;
    };
  }, [seed, records, byKey]);

  const mates = found?.seed === seed.key ? found.records : null;
  if (mates?.length === 0) return null;
  return (
    <div className="goes-with">
      <span className="field-hint">Then, from your shelf</span>
      <ul>
        {mates?.map((record, index) => (
          <li key={record.key} style={{'--at': index} as CSSProperties}>
            <button type="button" onClick={() => onOpen(record)} title={`${record.title}, ${record.artist}`}>
              <Cover src={byKey.get(record.key)?.spotify?.coverSmall ?? record.cover} title={record.title} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Records on the timeline whose release day is within three days, yours first. */
function ThisWeek({allAlbums, collection, wishlist, onOpen}: WithRecords) {
  const [today] = useState(() => new Date());
  const found = useMemo(() => {
    const mine = (artist: string, title: string) =>
      collection.mediumsOf(artist, title).length > 0 || wishlist.has(wishKey(artist, title));
    const all = birthdays(allAlbums, today);
    return [...all.filter(({album}) => mine(album.artist, album.title)), ...all].filter(
      (item, index, list) => list.indexOf(item) === index,
    );
  }, [allAlbums, collection, wishlist, today]);
  if (found.length === 0) return null;
  return (
    <section className="shelf-card">
      <h3>Album birthdays</h3>
      <ul className="birthdays">
        {found.slice(0, 3).map(({album, years, inDays}) => {
          const owned = collection.mediumsOf(album.artist, album.title).length > 0;
          const wished = wishlist.has(wishKey(album.artist, album.title));
          return (
            <li key={album.id}>
              <button type="button" onClick={() => onOpen(album.id)}>
                <Cover src={album.spotify?.coverSmall ?? null} title={album.title} />
                <span>
                  <b>
                    {album.title} {inDays < 0 ? 'turned' : 'turns'} {years}, {whenIs(inDays)}
                  </b>
                  <span className="genre-album-meta">
                    {album.artist}
                    {owned ? ' · on your shelf' : wished ? ' · in your hunt' : ''}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Discogs' own estimate of the collection, from its sold prices. */
function ShelfValue() {
  const [value, setValue] = useState<CollectionValue | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let wanted = true;
    fetchCollectionValue().then(
      found => wanted && setValue(found),
      () => wanted && setFailed(true),
    );
    return () => {
      wanted = false;
    };
  }, []);
  if (failed || !value) return null;
  return (
    <section className="shelf-card">
      <h3>Worth on Discogs</h3>
      <p className="shelf-value">
        {euros.format(value.minimum)} to {euros.format(value.maximum)}
      </p>
      <p className="field-hint">About {euros.format(value.median)}, from what copies sold for.</p>
    </section>
  );
}
