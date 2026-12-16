import {useEffect, useMemo, useState} from 'react';
import type {GalaxyLink} from './api';
import type {Chart, ChartInput} from './chart';
import type {Album} from './types';

export interface Star {
  album: Album;
  x: number;
  y: number;
  /** Width of the cover, in galaxy units. */
  size: number;
}

export interface Beam {
  source: Star;
  target: Star;
  strength: number;
  kind: GalaxyLink[3];
}

interface Charted {
  key: string;
  albums: Album[];
  links: GalaxyLink[];
  places: Chart;
}

/** The charts made since the page opened, so coming back to the galaxy (or to a filter) shows it at once. */
const charts = new Map<string, Charted>();

/**
 * Where every album of the galaxy goes. A worker does the sums, so the page stays free meanwhile: the chart before
 * stays up until the new one is ready. Waits for the links (null while they load).
 */
export function useChart(albums: Album[], links: GalaxyLink[] | null, firstYear: number) {
  const wanted = useMemo(() => {
    if (!links) return null;
    const ids = new Set(albums.map(album => album.id));
    const visible = links.filter(([first, second]) => ids.has(first) && ids.has(second));
    return {key: `${firstYear}|${visible.length}|${albums.map(album => `${album.id}:${album.year}`).join()}`, visible};
  }, [albums, links, firstYear]);

  const [shown, setShown] = useState<Charted | null>(null);
  const known = wanted && charts.get(wanted.key);
  if (known && known !== shown) setShown(known);

  useEffect(() => {
    if (!wanted || charts.has(wanted.key)) return;
    const worker = new Worker(new URL('./chart-worker.ts', import.meta.url), {type: 'module'});
    worker.onmessage = (event: MessageEvent<Chart>) => {
      const charted = {key: wanted.key, albums, links: wanted.visible, places: event.data};
      charts.set(wanted.key, charted);
      setShown(charted);
      worker.terminate();
    };
    const input: ChartInput = {
      albums: albums.map(({id, year}) => ({id, year})),
      links: wanted.visible,
      firstYear,
    };
    worker.postMessage(input);
    return () => worker.terminate();
  }, [wanted, albums, firstYear]);

  return useMemo(() => {
    const stars: Star[] = (shown?.albums ?? []).map((album, index) => ({album, ...shown!.places[index]}));
    const byId = new Map(stars.map(star => [star.album.id, star]));
    const beams: Beam[] = (shown?.links ?? []).map(([source, target, strength, kind]) => ({
      source: byId.get(source)!,
      target: byId.get(target)!,
      strength,
      kind,
    }));
    return {stars, beams, byId};
  }, [shown]);
}
