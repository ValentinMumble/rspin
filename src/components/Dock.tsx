import type {CSSProperties} from 'react';
import {VIEWS, type View} from '../views';

const ICONS: Record<View, string> = {
  timeline: 'M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4',
  galaxy: 'M12 3c.9 5.2 3.8 8.1 9 9-5.2.9-8.1 3.8-9 9-.9-5.2-3.8-8.1-9-9 5.2-.9 8.1-3.8 9-9z',
  genres: 'M4 6h16M4 12h11M4 18h7',
  wishlist: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
};

/** What scrolls in the views, for a tap on the open one to go back to its top. */
const SCROLLERS = '.wish-wall, .shelf-main, .discover, .picker, .genre-list, .genre-detail';

/** The views on phones, on a glass bar at the bottom (papyrus/design/liquid-glass.md). */
export function Dock({view, onView}: {view: View; onView: (view: View) => void}) {
  const index = VIEWS.findIndex(({key}) => key === view);
  return (
    <nav className="dock" aria-label="Views" style={{'--count': VIEWS.length, '--index': index} as CSSProperties}>
      <span className="dock-lens" aria-hidden="true" />
      {VIEWS.map(({key, label}) => (
        <button
          key={key}
          type="button"
          aria-current={view === key ? 'page' : undefined}
          onClick={() => {
            if (view !== key) onView(key);
            else document.querySelectorAll(SCROLLERS).forEach(list => list.scrollTo({top: 0, behavior: 'smooth'}));
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={ICONS[key]} />
          </svg>
          {label}
        </button>
      ))}
    </nav>
  );
}
