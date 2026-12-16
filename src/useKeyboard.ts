import {useEffect, useEffectEvent, type RefObject} from 'react';
import type {TimelineHandle} from './components/Timeline';

interface Keys {
  timeline: RefObject<TimelineHandle | null>;
  /** The arrows go from one album to the next while the panel is open, and travel along the timeline otherwise. */
  onArrow: (direction: 1 | -1) => void;
  onEscape: () => void;
}

/** The keys that work anywhere on the page, but in a field or a dialog. */
export function useKeyboard({timeline, onArrow, onEscape}: Keys) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) {
      if (event.key === 'Escape') target.blur();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey || !timeline.current) return;
    switch (event.key) {
      case 'Escape':
        onEscape();
        break;
      case 'ArrowRight':
        onArrow(1);
        break;
      case 'ArrowLeft':
        onArrow(-1);
        break;
      case 'PageDown':
        timeline.current.step(1, true);
        break;
      case 'PageUp':
        timeline.current.step(-1, true);
        break;
      case 'Home':
        timeline.current.scrollToEdge('start');
        break;
      case 'End':
        timeline.current.scrollToEdge('end');
        break;
      case '/':
        document.querySelector<HTMLInputElement>('.topbar .search')?.focus();
        break;
      default:
        return;
    }
    event.preventDefault();
  });

  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);
}
