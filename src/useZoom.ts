import {select} from 'd3-selection';
import {zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform} from 'd3-zoom';
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';

/** Pan with a drag, zoom with the wheel or a pinch, on an SVG that fills its container. */
export function useZoom(onZoom?: () => void) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  /** The group that moves. */
  const sceneRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const transformRef = useRef<ZoomTransform>(zoomIdentity);
  const onZoomRef = useRef(onZoom);
  const [size, setSize] = useState({width: 0, height: 0});
  const sizeRef = useRef(size);
  const frame = useRef(0);
  useEffect(() => {
    onZoomRef.current = onZoom;
  });

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => {
      sizeRef.current = {width: container.clientWidth, height: container.clientHeight};
      setSize(sizeRef.current);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.12, 8])
      // Known here: d3 would measure the page again at every step of a move.
      .extent(() => [
        [0, 0],
        [sizeRef.current.width, sizeRef.current.height],
      ])
      .on('zoom', (event: {transform: ZoomTransform}) => {
        transformRef.current = event.transform;
        sceneRef.current?.setAttribute('transform', event.transform.toString());
        onZoomRef.current?.();
      });
    select(svg).call(behavior).on('dblclick.zoom', null);
    zoomRef.current = behavior;
    return () => {
      cancelAnimationFrame(frame.current);
      select(svg).on('.zoom', null);
    };
  }, []);

  const moveTo = useCallback((target: ZoomTransform, duration = 650) => {
    const svg = svgRef.current;
    const behavior = zoomRef.current;
    if (!svg || !behavior) return;
    cancelAnimationFrame(frame.current);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (duration <= 0 || reduced) {
      behavior.transform(select(svg), target);
      return;
    }
    const start = transformRef.current;
    const started = performance.now();
    const advance = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const scale = start.k + (target.k - start.k) * eased;
      const x = start.x + (target.x - start.x) * eased;
      const y = start.y + (target.y - start.y) * eased;
      behavior.transform(select(svg), zoomIdentity.translate(x, y).scale(scale));
      if (progress < 1) frame.current = requestAnimationFrame(advance);
    };
    frame.current = requestAnimationFrame(advance);
  }, []);

  return {containerRef, svgRef, sceneRef, transformRef, size, moveTo};
}
