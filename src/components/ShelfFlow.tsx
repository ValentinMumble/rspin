import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {useBackdrop} from '../backdrop';
import {largestCover, mediumCover, useCovers} from '../covers';
import {mediumNames} from '../owned';
import type {Format} from '../shops';
import type {Owned} from '../types';
import {wheelSteps} from '../wheel';
import {ArtistLink} from './ArtistPanel';
import {Cover} from './Cover';
import type {WithRecords} from './RecordsView';
import {Stars} from './Stars';

/** Covers drawn on each side of the one in front. */
const AROUND = 6;
/** The ones beside it are nearly as large on screen: they get a sharp cover too. */
const SHARP = 2;
/** A drag this long, in pixels, moves one record. */
const STEP = 48;

/** The shelf one record at a time, the others turned away on each side, as Cover Flow did. */
export function ShelfFlow({
  records,
  format,
  index,
  onIndex,
  byKey,
  collection,
  owner,
  onOpen,
  onSuggest,
  onArtist,
  onGoesWith,
}: WithRecords & {
  records: Owned[];
  /** What the shelf shows: a record owned on both is drawn as this one, or as vinyl. */
  format: Format;
  index: number;
  onIndex: (index: number) => void;
  /** Shows the records that go with this one. */
  onGoesWith: (key: string) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const latest = useRef({index, count: records.length, onIndex});
  useLayoutEffect(() => {
    latest.current = {index, count: records.length, onIndex};
  });
  const drag = useRef({x: 0, held: false, moved: false});

  const go = (next: number) => {
    const {count, onIndex: move} = latest.current;
    move(Math.max(0, Math.min(count - 1, next)));
  };

  // A wheel or a trackpad swipe moves the records, not the page: React's own wheel handler cannot stop the page.
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const stepsOf = wheelSteps();
    const wheel = (event: WheelEvent) => {
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      event.preventDefault();
      const steps = stepsOf(delta, event.timeStamp);
      if (steps === 0) return;
      const {index: now, count, onIndex: move} = latest.current;
      move(Math.max(0, Math.min(count - 1, now + steps)));
    };
    element.addEventListener('wheel', wheel, {passive: false});
    return () => element.removeEventListener('wheel', wheel);
  }, []);

  const keys = (event: KeyboardEvent) => {
    const moves: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: records.length - 1,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    // The timeline listens to the same keys: they stay here.
    event.stopPropagation();
    go(moves[event.key]);
  };

  const press = (event: PointerEvent) => {
    drag.current = {x: event.clientX, held: true, moved: false};
  };
  const move = (event: PointerEvent) => {
    const held = drag.current;
    if (!held.held) return;
    const steps = Math.trunc((held.x - event.clientX) / STEP);
    if (steps === 0) return;
    held.moved = true;
    held.x -= steps * STEP;
    go(latest.current.index + steps);
  };

  const onCd = ({mediums}: Owned) => mediums.includes('cd') && (format === 'cd' || !mediums.includes('vinyl'));
  const front = records[index];
  const onTimeline = (record?: Owned) => record && byKey.get(record.key)?.spotify?.coverSmall;
  const {found, rested} = useCovers(front, onTimeline(front));
  const coverOf = (record: Owned) => onTimeline(record) ?? found[record.key] ?? record.cover;
  useBackdrop(front && coverOf(front));
  if (!front) return null;
  const album = byKey.get(front.key);
  const open = (record: Owned) => {
    const found = byKey.get(record.key);
    if (found) onOpen(found.id);
    else onSuggest(`${record.artist} ${record.title}`);
  };

  return (
    <div className="flow">
      <div
        ref={stage}
        className="flow-stage"
        tabIndex={0}
        role="listbox"
        aria-label="Your shelf: left and right arrows move along it"
        aria-activedescendant={`flow-${index}`}
        onKeyDown={keys}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={() => (drag.current.held = false)}
        onPointerCancel={() => (drag.current.held = false)}
        onPointerLeave={() => (drag.current.held = false)}
      >
        {records.slice(Math.max(0, index - AROUND), index + AROUND + 1).map((record, position) => {
          const at = Math.max(0, index - AROUND) + position;
          const offset = at - index;
          const side = Math.sign(offset);
          const style = {
            '--x': side * (Math.abs(offset) ? 0.62 + (Math.abs(offset) - 1) * 0.26 : 0),
            '--turn': `${side * -58}deg`,
            '--depth': `${Math.abs(offset) ? -120 : 0}px`,
            zIndex: AROUND + 1 - Math.abs(offset),
          } as CSSProperties;
          const cover = coverOf(record);
          const largest = offset === 0 && rested ? largestCover(cover) : null;
          return (
            <div
              key={record.key}
              id={`flow-${at}`}
              role="option"
              aria-selected={offset === 0}
              aria-label={`${record.title}, ${record.artist}`}
              className={`flow-item ${onCd(record) ? 'is-cd' : 'is-vinyl'}${offset === 0 ? ' is-front' : ''}`}
              style={style}
              onClick={() => {
                if (drag.current.moved) return;
                if (offset === 0) open(record);
                else go(at);
              }}
            >
              {/* The disc slides out of the one in front only: one on each of the 13 would be slow to draw. */}
              {offset === 0 && <span className="flow-disc" aria-hidden="true" />}
              <div className="flow-case">
                <Cover src={cover && Math.abs(offset) <= SHARP ? mediumCover(cover) : cover} title={record.title} />
                {largest && <Largest key={largest} src={largest} />}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flow-caption">
        <b>{front.title}</b>
        <span className="genre-album-meta">
          <ArtistLink artist={front.artist} title={front.title} onArtist={onArtist} />
          {front.year && ` · ${front.year}`}
          {front.mediums.length > 0 && ` · ${mediumNames(front.mediums)}`}
        </span>
        {owner && front.copies && (
          <Stars
            label={`Your stars for ${front.title}`}
            name="Rating"
            rating={front.rating}
            onRate={rating => collection.rate(front, rating)}
          />
        )}
        <div className="flow-actions">
          <button type="button" className="go" onClick={() => open(front)}>
            {album ? 'Listen' : owner ? 'Add to timeline' : 'Suggest'}
          </button>
          <button type="button" className="toggle" onClick={() => onGoesWith(front.key)}>
            Goes with it
          </button>
        </div>
      </div>
    </div>
  );
}

/** The largest cover, over the one already there once it is loaded. */
function Largest({src}: {src: string}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <img
      className={`flow-largest${loaded ? ' is-loaded' : ''}`}
      src={src}
      alt=""
      decoding="async"
      onLoad={() => setLoaded(true)}
    />
  );
}
