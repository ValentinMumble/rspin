import {useEffect, useMemo, useState} from 'react';
import {fetchCollectionValue} from '../api';
import {mediumNames} from '../owned';
import {birthdays, dayNumber, moodOf, MOODS, pickOne, whenIs, type Mood} from '../shelf';
import type {CollectionValue, Owned} from '../types';
import {wishKey} from '../wishes';
import {Cover} from './Cover';
import type {WithRecords} from './RecordsView';

const euros = new Intl.NumberFormat('en-IE', {style: 'currency', currency: 'EUR', maximumFractionDigits: 0});

/** Beside the shelf: a record for tonight, the records whose birthday is this week, and what the shelf is worth. */
export function ShelfCards(props: WithRecords & {records: Owned[]}) {
  return (
    <aside className="shelf-cards" aria-label="From your shelf">
      <Tonight {...props} />
      <ThisWeek {...props} />
      {props.owner && <ShelfValue />}
    </aside>
  );
}

/** A record to play tonight, picked again with the dice, calm or loud from its tags. */
function Tonight({records, byKey, owner, onOpen, onSuggest}: WithRecords & {records: Owned[]}) {
  const [today] = useState(() => new Date());
  const [mood, setMood] = useState<Mood>('any');
  const [pickedKey, setPickedKey] = useState<string | null>(null);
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
  const picked =
    candidates.find(({key}) => key === pickedKey) ??
    candidates[(dayNumber(today) * 31) % Math.max(1, candidates.length)] ??
    null;
  const album = picked && byKey.get(picked.key);

  return (
    <section className="shelf-card">
      <div className="shelf-card-top">
        <h3>Tonight</h3>
        <button
          type="button"
          className="dice"
          aria-label="Pick another record"
          title="Pick another record"
          disabled={candidates.length < 2}
          onClick={() => setPickedKey(pickOne(candidates, picked)?.key ?? null)}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <rect x="3" y="3" width="18" height="18" rx="4" />
            <circle cx="8.5" cy="8.5" r="1.3" fill="currentColor" />
            <circle cx="12" cy="12" r="1.3" fill="currentColor" />
            <circle cx="15.5" cy="15.5" r="1.3" fill="currentColor" />
          </svg>
        </button>
      </div>
      {picked ? (
        <button
          type="button"
          className="shelf-pick"
          onClick={() => (album ? onOpen(album.id) : onSuggest(`${picked.artist} ${picked.title}`))}
          title={album ? `Open ${picked.title}` : `${owner ? 'Add' : 'Suggest'} ${picked.title}`}
        >
          <Cover src={album?.spotify?.cover ?? picked.cover} title={picked.title} />
          <span>
            <b>{picked.title}</b>
            <span className="genre-album-meta">
              {picked.artist}
              {picked.year && ` · ${picked.year}`}
              {picked.mediums.length > 0 && ` · ${mediumNames(picked.mediums)}`}
            </span>
          </span>
        </button>
      ) : (
        <p className="field-hint">No {mood} record on the timeline yet.</p>
      )}
      <div className="moods" role="group" aria-label="Mood">
        {MOODS.map(({key, label}) => (
          <button
            key={key}
            type="button"
            aria-pressed={mood === key}
            onClick={() => {
              setMood(key);
              setPickedKey(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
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
