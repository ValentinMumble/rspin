import {useEffect, useRef, type ReactNode} from 'react';
import {cssVars} from '../style';

interface PanelProps {
  /** What is open: the panel goes back to its top when it changes. */
  contentKey: string;
  /** The accent of its content (a scene's colour). */
  color?: string;
  /** The buttons at its top left. */
  nav: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/** A click on one of these opens something else in the panel instead of closing it. */
const OPENERS = '.card, .galaxy-star, .genre-album, .wish-cover, .artist-link, .dialog-backdrop';

/** The panel on the right (a sheet on phones) that holds an album or an artist. */
export function Panel({contentKey, color, nav, onClose, children}: PanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    // Opened from the search box (Enter steps through matches): leave the focus there.
    if (document.activeElement?.closest('.search')) return;
    closeRef.current?.focus({preventScroll: true});
  }, []);

  useEffect(() => {
    panelRef.current?.scrollTo({top: 0});
    // The link that was clicked left with the old content.
    if (document.activeElement === document.body) closeRef.current?.focus({preventScroll: true});
  }, [contentKey]);

  // A click outside the panel closes it, except on an album, which opens that album instead, and in a dialog
  // opened from the panel (adding an album from Explore).
  // Listening in the bubble phase means a drag on the timeline (whose click is swallowed) never closes it.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      // The path, not the target's parents: the click may have replaced what was clicked already.
      const path = event.composedPath();
      if (path.some(node => node === panelRef.current || (node instanceof Element && node.matches(OPENERS)))) return;
      onCloseRef.current();
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  return (
    <>
      <div className="panel-backdrop" onClick={onClose} />
      <aside
        ref={panelRef}
        className="panel"
        aria-labelledby="panel-title"
        style={color ? cssVars({'--scene': color}) : undefined}
      >
        <div className="panel-nav">
          <div className="panel-steps">{nav}</div>
          <button ref={closeRef} type="button" className="round" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </aside>
    </>
  );
}
