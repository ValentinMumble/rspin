import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';
import {zoomIdentity} from 'd3-zoom';
import {useEffect, useMemo, useRef} from 'react';
import type {Suggestion} from '../similar';
import {seeded} from '../space';
import type {Wish} from '../types';
import {useZoom} from '../useZoom';

interface WishlistMapProps {
  /** The records you want or love: suggestions stand around them. */
  wishes: Pick<Wish, 'key' | 'title' | 'cover'>[];
  suggestions: Suggestion[];
  pickedKey: string | null;
  onPick: (key: string | null) => void;
}

interface Dot extends SimulationNodeDatum {
  key: string;
  title: string;
  cover: string | null;
  size: number;
  kind: 'wish' | 'known' | 'missing';
}

interface Line extends SimulationLinkDatum<Dot> {
  /** The suggestion's closest wish, or its second one. */
  closest: boolean;
}

const WISH_SIZE = 88;
/** Steps to find a place for every record: more of them take longer and do not part the records better. */
const STEPS = 150;
/** Room around a cover, for the titles. */
const LABEL = 24;

/** Before the map knows its size. */
const EMPTY: {dots: Dot[]; lines: Line[]; bounds: Record<'left' | 'right' | 'top' | 'bottom', number>} = {
  dots: [],
  lines: [],
  bounds: {left: 0, right: 0, top: 0, bottom: 0},
};

const shorten = (text: string) => (text.length > 20 ? `${text.slice(0, 19).trimEnd()}…` : text);

/** The records you want or love, large, each with the similar records around it: the better the match, the bigger. */
export function WishlistMap({wishes, suggestions, pickedKey, onPick}: WishlistMapProps) {
  const {containerRef, svgRef, sceneRef, size, moveTo} = useZoom();
  // The screen's shape, rounded so a small resize does not move every record.
  const shape = size.height ? Math.min(3, Math.max(0.5, Math.round((size.width / size.height) * 2) / 2)) : null;

  const layout = useMemo(() => {
    if (shape === null) return EMPTY;
    const start = (key: string, radius: number) => {
      const angle = seeded(key) * Math.PI * 2;
      return {x: Math.cos(angle) * radius, y: Math.sin(angle) * radius};
    };
    const dots: Dot[] = wishes.map(({key, title, cover}) => ({
      key,
      title,
      cover,
      size: WISH_SIZE,
      kind: 'wish',
      ...start(key, 60 + wishes.length * 22),
    }));
    const byKey = new Map(dots.map(dot => [dot.key, dot]));
    const lines: Line[] = [];
    for (const {key, title, cover, album, score, from} of suggestions) {
      const home = byKey.get(from[0]);
      const near = start(key, 90);
      const dot: Dot = {
        key,
        title,
        cover,
        size: 42 + score * 24,
        kind: album ? 'known' : 'missing',
        x: (home?.x ?? 0) + near.x,
        y: (home?.y ?? 0) + near.y,
      };
      dots.push(dot);
      from.slice(0, 2).forEach((seed, index) => {
        if (byKey.has(seed)) lines.push({source: key, target: seed, closest: index === 0});
      });
    }
    const simulation = forceSimulation(dots)
      .alphaDecay(1 - 0.001 ** (1 / STEPS))
      .force(
        'link',
        forceLink<Dot, Line>(lines)
          .id(dot => dot.key)
          .distance(104)
          .strength(line => (line.closest ? 0.5 : 0.08)),
      )
      .force(
        'charge',
        forceManyBody<Dot>().strength(dot => (dot.kind === 'wish' ? -420 : -90)),
      )
      // Pulled together more along the screen's short side, so the map takes the screen's shape.
      .force('x', forceX<Dot>(0).strength(0.07 / shape))
      .force('y', forceY<Dot>(0).strength(0.07 * shape))
      .force('collide', forceCollide<Dot>(dot => dot.size / 2 + LABEL).iterations(2))
      .stop();
    simulation.tick(STEPS);
    const edge = (side: (dot: Dot) => number, pick: (...values: number[]) => number) => pick(...dots.map(side));
    const bounds = {
      left: edge(dot => (dot.x ?? 0) - dot.size / 2, Math.min),
      right: edge(dot => (dot.x ?? 0) + dot.size / 2, Math.max),
      top: edge(dot => (dot.y ?? 0) - dot.size / 2, Math.min),
      bottom: edge(dot => (dot.y ?? 0) + dot.size / 2 + LABEL, Math.max),
    };
    return {dots, lines, bounds};
  }, [wishes, suggestions, shape]);

  // The whole map on screen when it opens, and again when its records change: a new one can land anywhere.
  const fitted = useRef('');
  useEffect(() => {
    if (!size.width || layout.dots.length === 0) return;
    const {left, right, top, bottom} = layout.bounds;
    const margin = 24;
    const scale = Math.min(
      1.5,
      (size.width - margin * 2) / (right - left),
      (size.height - margin * 2) / (bottom - top),
    );
    const key = `${layout.dots.map(dot => dot.key).join()}:${size.width}:${size.height}`;
    if (fitted.current === key) return;
    const first = fitted.current === '';
    fitted.current = key;
    moveTo(
      zoomIdentity
        .translate(size.width / 2 - ((left + right) / 2) * scale, size.height / 2 - ((top + bottom) / 2) * scale)
        .scale(scale),
      first ? 0 : 500,
    );
  }, [layout, size, moveTo]);

  const company = useMemo(() => {
    if (!pickedKey) return null;
    const found = new Set([pickedKey]);
    for (const line of layout.lines) {
      const [source, target] = [line.source as Dot, line.target as Dot];
      if (source.key === pickedKey) found.add(target.key);
      if (target.key === pickedKey) found.add(source.key);
    }
    return found;
  }, [pickedKey, layout]);

  return (
    <div ref={containerRef} className="wish-map" onClick={() => onPick(null)}>
      <svg ref={svgRef} role="img" aria-label="Records you want or love, with similar records around each one">
        <defs>
          <clipPath id="wish-cover" clipPathUnits="objectBoundingBox">
            <rect width={1} height={1} rx={0.07} />
          </clipPath>
          <clipPath id="wish-disc" clipPathUnits="objectBoundingBox">
            <circle cx={0.5} cy={0.5} r={0.5} />
          </clipPath>
        </defs>
        <g ref={sceneRef}>
          {layout.lines.map(line => {
            const [source, target] = [line.source as Dot, line.target as Dot];
            const active = source.key === pickedKey || target.key === pickedKey;
            const faded = pickedKey !== null && !active;
            return (
              <line
                key={`${source.key}|${target.key}`}
                className={`wish-line${line.closest ? ' is-closest' : ''}${active ? ' is-active' : ''}${faded ? ' is-faded' : ''}`}
                x1={source.x}
                y1={source.y}
                x2={target.x}
                y2={target.y}
              />
            );
          })}
          {layout.dots.map(dot => {
            const half = dot.size / 2;
            const faded = company !== null && !company.has(dot.key);
            return (
              <g
                key={dot.key}
                className={`map-record is-${dot.kind}${dot.key === pickedKey ? ' is-picked' : ''}${faded ? ' is-faded' : ''}`}
                transform={`translate(${dot.x} ${dot.y})`}
                onClick={event => {
                  event.stopPropagation();
                  onPick(dot.key);
                }}
              >
                {dot.cover ? (
                  <image
                    href={dot.cover}
                    x={-half}
                    y={-half}
                    width={dot.size}
                    height={dot.size}
                    preserveAspectRatio="xMidYMid slice"
                    clipPath={dot.kind === 'wish' ? 'url(#wish-cover)' : 'url(#wish-disc)'}
                  />
                ) : null}
                {dot.kind === 'wish' ? (
                  <rect className="map-frame" x={-half} y={-half} width={dot.size} height={dot.size} rx={6} />
                ) : (
                  <circle className="map-frame" r={half} />
                )}
                <text y={half + 13}>{shorten(dot.title)}</text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
