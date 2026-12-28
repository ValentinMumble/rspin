import {useEffect, useLayoutEffect, useRef, type ReactNode} from 'react';
import {cssVars} from '../style';
import {useDrawer} from '../useDrawer';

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

/** A click on one of these never closes the panel, even when it already shows what the click opens. */
const OPENERS = '.card, .galaxy-star, .genre-album, .wish-cover, .artist-link, .dialog, .drawer-backdrop';

/** The panel on the right (a drawer on phones) that holds an album or an artist. */
export function Panel({contentKey, color, nav, onClose, children}: PanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const {drawerRef: panelRef, close} = useDrawer<HTMLElement>(onClose);

  useEffect(() => {
    // Opened from the search box (Enter steps through matches): leave the focus there.
    if (document.activeElement?.closest('.search')) return;
    closeRef.current?.focus({preventScroll: true});
  }, []);

  useEffect(() => {
    panelRef.current?.scrollTo({top: 0});
    // The link that was clicked left with the old content.
    if (document.activeElement === document.body) closeRef.current?.focus({preventScroll: true});
  }, [contentKey, panelRef]);

  const shown = useRef(contentKey);
  useLayoutEffect(() => {
    shown.current = contentKey;
  }, [contentKey]);

  // A click outside the panel closes it, except on an album, which opens that album instead, and in a dialog
  // opened from the panel (adding an album from Explore).
  // Listening in the bubble phase means a drag on the timeline (whose click is swallowed) never closes it.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    /** What the panel showed when the click began: nothing yet when that click opened it. */
    let before: string | null = null;
    const onClickStart = () => {
      before = shown.current;
    };
    const onClick = (event: MouseEvent) => {
      // This very click opened the panel, or something else in it.
      if (before !== shown.current) return;
      // The path, not the target's parents: the click may have replaced what was clicked already.
      const path = event.composedPath();
      if (path.some(node => node === panelRef.current || (node instanceof Element && node.matches(OPENERS)))) return;
      onCloseRef.current();
    };
    document.addEventListener('click', onClickStart, true);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('click', onClickStart, true);
      document.removeEventListener('click', onClick);
    };
  }, [panelRef]);

  return (
    <>
      <div className="panel-backdrop drawer-backdrop" onClick={close} />
      <aside
        ref={panelRef}
        className="panel drawer"
        aria-labelledby="panel-title"
        style={color ? cssVars({'--scene': color}) : undefined}
      >
        <div className="panel-nav drawer-bar">
          <div className="panel-steps">{nav}</div>
          <button ref={closeRef} type="button" className="round" onClick={close} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </aside>
    </>
  );
}
