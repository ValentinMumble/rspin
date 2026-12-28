import type {ReactNode} from 'react';
import {useDrawer} from '../useDrawer';

interface DialogProps {
  title: string;
  onClose: () => void;
  /** Keeps its size on phones while its content changes. */
  steady?: boolean;
  children: ReactNode;
}

/** A centered modal, a drawer on phones: Escape or a click outside closes it, and keys never reach the timeline. */
export function Dialog({title, onClose, steady = false, children}: DialogProps) {
  const {drawerRef, close} = useDrawer<HTMLDivElement>(onClose);
  return (
    <>
      <div className="dialog-backdrop drawer-backdrop" onClick={close} />
      <div
        ref={drawerRef}
        className={`dialog drawer${steady ? ' is-steady' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onKeyDown={event => {
          if (event.key === 'Escape') onClose();
          event.stopPropagation();
        }}
      >
        <div className="dialog-head drawer-bar">
          <h2>{title}</h2>
          <button type="button" className="round" onClick={close} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </>
  );
}
