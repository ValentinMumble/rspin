import {useLayoutEffect, useRef} from 'react';
import {LARGEST, USUAL} from '../sizes';

/** Makes the covers larger: a slider, or one button on a phone. The first record on screen stays where it is, so nobody loses their place. */
export function CoverSize({size, onSize}: {size: string; onSize: (size: string) => void}) {
  const slider = useRef<HTMLInputElement>(null);
  const place = useRef<{record: Element; top: number; scroll: number} | null>(null);
  const wallOf = () => slider.current?.closest('.wishlist')?.querySelector('.wish-wall, .picker');

  const large = Number(size) > Number(USUAL);

  const change = (next: string) => {
    const wall = wallOf();
    const kept = place.current;
    // The same record all along a drag: a new one at each step would drift.
    if (wall && !(kept?.record.isConnected && kept.scroll === wall.scrollTop)) {
      const start = wall.getBoundingClientRect().top;
      const record = [...wall.querySelectorAll('li')].find(item => item.getBoundingClientRect().top >= start);
      place.current =
        record && wall.scrollTop > 0 ? {record, top: record.getBoundingClientRect().top, scroll: wall.scrollTop} : null;
    }
    onSize(next);
  };

  useLayoutEffect(() => {
    const wall = wallOf();
    const kept = place.current;
    if (!wall || !kept?.record.isConnected) return;
    wall.scrollTop += kept.record.getBoundingClientRect().top - kept.top;
    kept.scroll = wall.scrollTop;
  }, [size]);

  return (
    <>
      <label className="cover-size" title="Cover size">
        <input
          ref={slider}
          type="range"
          min="0"
          max={LARGEST}
          aria-label="Cover size"
          value={size}
          onChange={event => change(event.target.value)}
        />
      </label>
      <button
        type="button"
        className="cover-larger"
        aria-label="Larger covers"
        aria-pressed={large}
        onClick={() => change(large ? USUAL : String(LARGEST))}
      >
        <svg viewBox="0 0 14 14" aria-hidden="true">
          <path d="M1 1h4.5v4.5H1zM8.5 1H13v4.5H8.5zM1 8.5h4.5V13H1zM8.5 8.5H13V13H8.5z" />
        </svg>
      </button>
    </>
  );
}
