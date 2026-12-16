import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceRadial,
  forceSimulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';
import type {GalaxyLink} from './api';
import {seeded} from './space';

/** Places every album of the galaxy. Takes a few hundred milliseconds, so it runs in a worker (chart-worker.ts). */

export interface ChartInput {
  albums: {id: string; year: number}[];
  links: GalaxyLink[];
  firstYear: number;
}

export interface Place {
  x: number;
  y: number;
  /** Width of the cover, in galaxy units. */
  size: number;
}

/** A place per album, in the order of the albums. */
export type Chart = Place[];

interface Node extends SimulationNodeDatum {
  id: string;
  ring: number;
  size: number;
}

interface Beam extends SimulationLinkDatum<Node> {
  strength: number;
}

const RING_START = 90;
const RING_STEP = 19;

/** Each year has its ring: the first year near the centre, today at the rim. */
export function ringRadius(year: number, firstYear: number) {
  return RING_START + (year - firstYear) * RING_STEP;
}

export function chart({albums, links, firstYear}: ChartInput): Chart {
  const degree = new Map<string, number>();
  for (const [first, second] of links) {
    degree.set(first, (degree.get(first) ?? 0) + 1);
    degree.set(second, (degree.get(second) ?? 0) + 1);
  }
  const nodes: Node[] = albums.map(({id, year}) => {
    const angle = seeded(id) * Math.PI * 2;
    const ring = ringRadius(year, firstYear);
    return {
      id,
      ring,
      size: 24 + Math.min(12, Math.sqrt(degree.get(id) ?? 0) * 3),
      x: Math.cos(angle) * ring,
      y: Math.sin(angle) * ring,
    };
  });
  const beams: Beam[] = links.map(([source, target, strength]) => ({source, target, strength}));
  const simulation = forceSimulation(nodes)
    .force(
      'link',
      forceLink<Node, Beam>(beams)
        .id(node => node.id)
        .distance(42)
        .strength(beam => 0.05 + beam.strength * 0.25),
    )
    .force('charge', forceManyBody<Node>().strength(-12))
    .force('radial', forceRadial<Node>(node => node.ring).strength(0.55))
    .force(
      'collide',
      forceCollide<Node>(node => node.size / 2 + 3),
    )
    .stop();
  // Distance from the centre is time: after each step, put every album back on its year's ring (with a little
  // play so covers can make room). Similarity then only moves albums around the circle, never across years.
  const play = RING_STEP * 0.4;
  for (let tick = 0; tick < 300; tick += 1) {
    simulation.tick();
    for (const node of nodes) {
      const x = node.x ?? 0;
      const y = node.y ?? 0;
      const radius = Math.hypot(x, y) || 1;
      const kept = Math.min(node.ring + play, Math.max(node.ring - play, radius));
      node.x = (x / radius) * kept;
      node.y = (y / radius) * kept;
    }
  }
  return nodes.map(node => ({x: node.x ?? 0, y: node.y ?? 0, size: node.size}));
}
