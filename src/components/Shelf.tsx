import {useMemo, useRef, useState} from 'react';
import {FORMATS} from '../shops';
import {oneOf, useStored} from '../stored';
import {useMedia} from '../useMedia';
import {addedOn, countOf, initial, jumpName, ORDERS, SHELF_ORDERS} from '../wishes';
import {CoverSize} from './CoverSize';
import {FormatSwitch} from './FormatSwitch';
import {OrderMenu} from './OrderMenu';
import {OwnedWall} from './OwnedWall';
import type {WithRecords} from './RecordsView';
import {ShelfCards} from './ShelfCards';
import {ShelfFlow} from './ShelfFlow';
import {ShelfSpines} from './ShelfSpines';

const DISPLAYS = [
  {key: 'flow', label: 'Flow'},
  {key: 'spines', label: 'Spines'},
  {key: 'grid', label: 'Grid'},
  /** The cards beside the shelf, where there is no room beside it. */
  {key: 'tonight', label: 'Tonight'},
] as const;
type Display = (typeof DISPLAYS)[number]['key'];

const FORMAT_KEYS = FORMATS.map(({key}) => key);

/** The records you own, from Discogs: in Cover Flow, as spines or as a grid, with a pick for tonight beside them. */
export function Shelf(props: WithRecords) {
  const {collection, byKey, size, onSize} = props;
  const {records, reading, news, error, refresh} = collection;
  const narrow = useMedia('(max-width: 1100px)');
  const [kept, setDisplay] = useStored<Display>(
    'retrospin.shelf-display',
    oneOf(
      DISPLAYS.map(({key}) => key),
      'flow',
    ),
  );
  const display = kept === 'tonight' && !narrow ? 'flow' : kept;
  const [order, setOrder] = useStored('retrospin.owned-order', oneOf(SHELF_ORDERS, 'artist'));
  const [format, setFormat] = useStored('retrospin.owned-format', oneOf(FORMAT_KEYS, 'any'));
  const [frontKey, setFrontKey] = useState<string | null>(null);
  /** The record picked for tonight, when it is not the day's. */
  const [tonight, setTonight] = useState<string | null>(null);
  const main = useRef<HTMLDivElement>(null);
  /** The letter under a finger sliding along the letters. */
  const slidTo = useRef<string | null>(null);

  const sorted = useMemo(
    () =>
      (records ?? [])
        .filter(({mediums}) => format === 'any' || mediums.includes(format))
        .map(record => addedOn(record, format))
        .sort(ORDERS[order].compare),
    [records, order, format],
  );
  // A whole collection has too many artists for a heading each: one per letter.
  const sections = useMemo(
    () => sorted.map(order === 'artist' ? record => initial(record.artist) : ORDERS[order].section),
    [sorted, order],
  );
  const names = useMemo(() => sections.map(jumpName), [sections]);
  const jumps = [...new Set(names)];
  /** One letter each: they share one line, and a finger slides along them. */
  const letters = jumps.every(name => name.length === 1);
  const found = sorted.findIndex(({key}) => key === frontKey);
  const index = found >= 0 ? found : 0;

  const jump = (name: string) => {
    const first = names.indexOf(name);
    if (display === 'flow') {
      setFrontKey(sorted[first]?.key ?? null);
      return;
    }
    main.current?.querySelector(`[data-jump="${CSS.escape(sections[first] ?? '')}"]`)?.scrollIntoView({block: 'start'});
  };

  if (!records) {
    return (
      <div className="wishlist-empty">
        <p>
          {reading
            ? 'Reading your collection…'
            : (error ?? 'Discogs is not connected yet: the site needs your personal key, in DISCOGS_TOKEN.')}
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="wishlist-head">
        <h2>Shelf</h2>
        <p aria-live="polite">
          <span className="head-count">
            {format === 'any'
              ? countOf(records)
              : `${sorted.length} of ${records.length} on ${format === 'cd' ? 'CD' : 'vinyl'}`}
          </span>
          {(error ?? news) && <span className="notice"> {error ?? news}</span>}
          {sorted.some(({key}) => !byKey.has(key)) && (
            <span className="shelf-legend">
              {' '}
              · <span className="elsewhere-mark">+</span> not on the timeline yet
            </span>
          )}
        </p>
        <div className="head-controls">
          <button
            type="button"
            className="toggle head-refresh"
            onClick={refresh}
            disabled={reading}
            title="Read your collection on Discogs now"
          >
            {reading ? 'Reading…' : 'Read it again'}
          </button>
          <div className="view-switch" role="group" aria-label="Show the shelf as">
            {DISPLAYS.filter(({key}) => narrow || key !== 'tonight').map(({key, label}) => (
              <button key={key} type="button" aria-pressed={display === key} onClick={() => setDisplay(key)}>
                {key === 'flow' && <span className="head-more">Cover </span>}
                {label}
              </button>
            ))}
          </div>
          {display === 'grid' && <CoverSize size={size} onSize={onSize} />}
          {display !== 'tonight' && (
            <>
              <OrderMenu order={order} orders={SHELF_ORDERS} labels={ORDERS} onOrder={setOrder} />
              <FormatSwitch label="Show" format={format} onFormat={setFormat} />
            </>
          )}
        </div>
      </header>

      <div className={`shelf${display === 'tonight' ? ' is-tonight' : ''}`}>
        <div className="shelf-main" ref={main}>
          {display === 'flow' && (
            <ShelfFlow
              {...props}
              records={sorted}
              format={format}
              index={index}
              onIndex={at => setFrontKey(sorted[at]?.key ?? null)}
              onGoesWith={key => {
                setTonight(key);
                if (narrow) setDisplay('tonight');
              }}
            />
          )}
          {display === 'spines' && <ShelfSpines {...props} records={sorted} sections={sections} />}
          {display === 'grid' && <OwnedWall {...props} records={sorted} sections={sections} />}
        </div>
        {display !== 'tonight' && jumps.length > 1 && (
          <nav
            className={`shelf-jumps${letters ? ' is-letters' : ''}`}
            aria-label="Jump to"
            onPointerMove={event => {
              if (!letters || event.pointerType !== 'touch') return;
              const under = document.elementFromPoint(event.clientX, event.clientY);
              const name = under?.closest<HTMLElement>('[data-name]')?.dataset.name;
              if (name && name !== slidTo.current) jump(name);
              slidTo.current = name ?? null;
            }}
          >
            {jumps.map(name => (
              <button
                key={name}
                type="button"
                data-name={name}
                aria-current={display === 'flow' && names[index] === name ? 'true' : undefined}
                onClick={() => jump(name)}
              >
                {name}
              </button>
            ))}
          </nav>
        )}
        {(!narrow || display === 'tonight') && (
          <ShelfCards {...props} records={records} pickedKey={tonight} onPick={setTonight} />
        )}
      </div>
    </>
  );
}
