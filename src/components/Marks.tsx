import type {ReactNode} from 'react';
import {mediumNames} from '../owned';
import type {Medium} from '../types';

/** What a cover wears in its corner: "Want" when wished for, a small vinyl or CD when owned. */
export function Marks({wished = false, owned = []}: {wished?: boolean; owned?: Medium[]}) {
  if (!wished && owned.length === 0) return null;
  return (
    <span className="marks" aria-hidden="true">
      {wished && <span className="is-wanted">Want</span>}
      {owned.map(medium => (
        <span key={medium} className={`is-${medium}`} title={`You own it on ${mediumNames([medium])}`}>
          {medium === 'other' && '✓'}
        </span>
      ))}
    </span>
  );
}

/** A cover outside the timeline, with the same discs. */
export function MarkedCover({owned, children}: {owned: Medium[]; children: ReactNode}) {
  return (
    <span className="marked-cover">
      {children}
      <Marks owned={owned} />
    </span>
  );
}
