import type {CSSProperties} from 'react';
import {Cover} from './Cover';

/** A throw of the dice: the covers on the sides of the cube, the one before it first. */
export interface Roll {
  id: number;
  /** The record it lands on. */
  to: string;
  sides: (string | null)[];
}

const picture = (cover: string | null): CSSProperties | undefined =>
  cover ? {backgroundImage: `url("${cover}")`} : undefined;

interface RollingCoverProps {
  src: string | null;
  /** Shown until the large one is there. */
  small: string | null;
  title: string;
  /** The throw it comes from, while it rolls. */
  roll: Roll | null;
  onLanded: () => void;
}

/** A large cover. Thrown, it is the front of a cube with other covers on its sides, which lands on it. */
export function RollingCover({src, small, title, roll, onLanded}: RollingCoverProps) {
  return (
    <span
      className="roll-stage"
      onAnimationEnd={event => {
        // The cube inside stops turning a little before.
        if (event.target === event.currentTarget) onLanded();
      }}
    >
      <span className="roll-cube">
        <span className="roll-side" style={picture(small)}>
          <Cover src={src} title={title} />
        </span>
        {roll?.sides.map((cover, index) => (
          <span key={index} className="roll-side" style={picture(cover)} aria-hidden="true" />
        ))}
      </span>
    </span>
  );
}

const LOW = 7.8;
const MID = 12;
const HIGH = 16.2;
const DIAGONAL = [
  [LOW, LOW],
  [HIGH, HIGH],
];
const CORNERS = [...DIAGONAL, [HIGH, LOW], [LOW, HIGH]];
const PIPS = [
  [[MID, MID]],
  DIAGONAL,
  [...DIAGONAL, [MID, MID]],
  CORNERS,
  [...CORNERS, [MID, MID]],
  [...CORNERS, [LOW, MID], [HIGH, MID]],
];

/** A die showing one to six. A new `roll` throws it. */
export function Die({face, roll}: {face: number; roll: number}) {
  return (
    <svg
      key={roll}
      className={roll ? 'is-thrown' : undefined}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="4" />
      {PIPS[face - 1]?.map(([x, y]) => (
        <circle key={`${x} ${y}`} cx={x} cy={y} r="1.6" fill="currentColor" stroke="none" />
      ))}
    </svg>
  );
}
