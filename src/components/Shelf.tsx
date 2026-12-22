import {useMemo, useRef, useState} from 'react';
import {FORMATS} from '../shops';
import {oneOf, useStored} from '../stored';
import {addedOn, countOf, initial, ORDERS, SHELF_ORDERS} from '../wishes';
import {CoverSize} from './CoverSize';
import {FormatSwitch} from './FormatSwitch';
import {OrderMenu} from './OrderMenu';
import {OwnedWall} from './OwnedWall';
import type {WithRecords} from './RecordsView';
import {ShelfCards} from './ShelfCards';
import {ShelfFlow} from './ShelfFlow';
import {ShelfSpines} from './ShelfSpines';

const DISPLAYS = [
  {key: 'flow', label: 'Cover Flow'},
  {key: 'spines', label: 'Spines'},
  {key: 'grid', label: 'Grid'},
] as const;
type Display = (typeof DISPLAYS)[number]['key'];

const FORMAT_KEYS = FORMATS.map(({key}) => key);

/** The records you own, from Discogs: in Cover Flow, as spines or as a grid, with a pick for tonight beside them. */
export function Shelf(props: WithRecords) {
  const {collection, byKey, size, onSize} = props;
  const {records, reading, news, error, refresh} = collection;
  const [display, setDisplay] = useStored<Display>(
    'retrospin.shelf-display',
    oneOf(
      DISPLAYS.map(({key}) => key),
      'flow',
    ),
  );
  const [order, setOrder] = useStored('retrospin.owned-order', oneOf(SHELF_ORDERS, 'artist'));
  const [format, setFormat] = useStored('retrospin.owned-format', oneOf(FORMAT_KEYS, 'any'));
  const [frontKey, setFrontKey] = useState<string | null>(null);
  const main = useRef<HTMLDivElement>(null);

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
  const jumps = [...new Set(sections)];
  const found = sorted.findIndex(({key}) => key === frontKey);
  const index = found >= 0 ? found : 0;

  const jump = (section: string) => {
    if (display === 'flow') {
      setFrontKey(sorted[sections.indexOf(section)]?.key ?? null);
      return;
    }
    main.current?.querySelector(`[data-jump="${CSS.escape(section)}"]`)?.scrollIntoView({block: 'start'});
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
          {format === 'any'
            ? countOf(records)
            : `${sorted.length} of ${records.length} on ${format === 'cd' ? 'CD' : 'vinyl'}`}
          {(error ?? news) && <span className="notice"> {error ?? news}</span>}
          {sorted.some(({key}) => !byKey.has(key)) && (
            <span className="shelf-legend">
              {' '}
              · <span className="elsewhere-mark">+</span> not on the timeline yet
            </span>
          )}
        </p>
        <button type="button" className="toggle" onClick={refresh} disabled={reading}>
          {reading ? 'Reading…' : 'Read it again'}
        </button>
        <div className="view-switch" role="group" aria-label="Show the shelf as">
          {DISPLAYS.map(({key, label}) => (
            <button key={key} type="button" aria-pressed={display === key} onClick={() => setDisplay(key)}>
              {label}
            </button>
          ))}
        </div>
        {display === 'grid' && <CoverSize size={size} onSize={onSize} />}
        <OrderMenu order={order} orders={SHELF_ORDERS} onOrder={setOrder} />
        <FormatSwitch label="Show" format={format} onFormat={setFormat} />
      </header>

      <div className="shelf">
        <div className="shelf-main" ref={main}>
          {display === 'flow' && (
            <ShelfFlow {...props} records={sorted} index={index} onIndex={at => setFrontKey(sorted[at]?.key ?? null)} />
          )}
          {display === 'spines' && <ShelfSpines {...props} records={sorted} sections={sections} />}
          {display === 'grid' && <OwnedWall {...props} records={sorted} sections={sections} />}
        </div>
        {jumps.length > 1 && (
          <nav className="shelf-jumps" aria-label="Jump to">
            {jumps.map(section => (
              <button
                key={section}
                type="button"
                aria-current={display === 'flow' && sections[index] === section ? 'true' : undefined}
                onClick={() => jump(section)}
              >
                {section}
              </button>
            ))}
          </nav>
        )}
        <ShelfCards {...props} records={records} />
      </div>
    </>
  );
}
