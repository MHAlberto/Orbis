import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoEquirectangular, geoGraticule, geoInterpolate, geoPath } from 'd3-geo';
import type {
  ArticleSummary,
  ConnectionArc,
  CountryGeoFeature,
  GeographicFeature,
  HydrologyDataset,
  MeasurePoint,
  SelectedPlace,
} from '@/types/atlas';
import type { HistoricalRoute } from '@/data/historical-routes';
import {
  countryToSelectedPlace,
  featureToSelectedPlace,
  getPoliticalCountryFill,
} from '@/lib/atlas-utils';
import { withBase } from '@/lib/paths';
import type { GlobeController } from './Globe3DView';

interface Map2DFallbackProps {
  countries: CountryGeoFeature[];
  features: GeographicFeature[];
  articles: ArticleSummary[];
  viewMode: 'political' | 'physical';
  showBorders: boolean;
  showLabels: boolean;
  showHydrology: boolean;
  hydrology: HydrologyDataset | null;
  showHistoricalRoutes: boolean;
  historicalRoutes: HistoricalRoute[];
  arcs: ConnectionArc[];
  activeTheme: string;
  measurePoints: MeasurePoint[];
  selectedPlace: SelectedPlace | null;
  baseUrl: string;
  onSelectPlace: (place: SelectedPlace) => void;
  controllerRef: React.RefObject<GlobeController | null>;
}

const MAP_WIDTH = 1200;
const MAP_HEIGHT = 600;
const MAX_ZOOM = 18;
const DRAG_THRESHOLD_PX = 5;

interface PointerPoint {
  x: number;
  y: number;
}

export const Map2DFallback: React.FC<Map2DFallbackProps> = ({
  countries,
  features,
  articles,
  viewMode,
  showBorders,
  showLabels,
  showHydrology,
  hydrology,
  showHistoricalRoutes,
  historicalRoutes,
  arcs,
  activeTheme,
  measurePoints,
  selectedPlace,
  baseUrl,
  onSelectPlace,
  controllerRef,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const viewportGroupRef = useRef<SVGGElement>(null);

  const [viewport, setViewport] = useState({ width: 1200, height: 600 });
  const [viewportMeasured, setViewportMeasured] = useState(false);
  const [transform, setTransform] = useState({ x: 0, y: 0, k: 1 });
  const [dragging, setDragging] = useState(false);
  const [hoverName, setHoverName] = useState<{ name: string; iso2?: string } | null>(null);
  const lastFocusedKeyRef = useRef<string | null>(null);

  // Gestión unificada de punteros (ratón + 1 dedo para arrastrar + 2 dedos para pellizco/pinch-zoom)
  const pointersRef = useRef<Map<number, PointerPoint>>(new Map());
  const gestureRef = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    startTx: number;
    startTy: number;
    startK: number;
    startDist: number;
    midScreenX: number;
    midScreenY: number;
    moved: boolean;
    capturedIds: Set<number>;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startTx: 0,
    startTy: 0,
    startK: 1,
    startDist: 0,
    midScreenX: 0,
    midScreenY: 0,
    moved: false,
    capturedIds: new Set(),
  });

  const transformRef = useRef(transform);
  const rafRef = useRef<number | null>(null);
  const commitTimerRef = useRef<number | null>(null);
  const pendingTransformRef = useRef<{ x: number; y: number; k: number } | null>(null);

  const commitTransform = useCallback(
    (updater: { x: number; y: number; k: number } | ((prev: { x: number; y: number; k: number }) => { x: number; y: number; k: number })) => {
      setTransform((prev) => {
        const base = transformRef.current;
        const next = typeof updater === 'function' ? updater(base) : updater;
        transformRef.current = next;
        if (viewportGroupRef.current) {
          viewportGroupRef.current.setAttribute(
            'transform',
            `translate(${next.x}, ${next.y}) scale(${next.k})`,
          );
        }
        return next.x === prev.x && next.y === prev.y && next.k === prev.k ? prev : next;
      });
    },
    [],
  );

  const cancelPendingRaf = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    pendingTransformRef.current = null;
  }, []);

  /**
   * Mutación directa del `transform` en el DOM durante arrastre/rueda/pellizco:
   * 0 re-renders de React sobre los 242 <path> mientras el usuario mueve el mapa (60/120 FPS).
   * Cuando el gesto se detiene (~110 ms), sincroniza el estado de React para actualizar etiquetas.
   */
  const scheduleTransform = useCallback((next: { x: number; y: number; k: number }) => {
    transformRef.current = next;
    pendingTransformRef.current = next;
    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const t = pendingTransformRef.current;
        if (t && viewportGroupRef.current) {
          viewportGroupRef.current.setAttribute(
            'transform',
            `translate(${t.x}, ${t.y}) scale(${t.k})`,
          );
        }
      });
    }
    if (commitTimerRef.current !== null) window.clearTimeout(commitTimerRef.current);
    commitTimerRef.current = window.setTimeout(() => {
      commitTimerRef.current = null;
      setTransform(transformRef.current);
    }, 110);
  }, []);

  useEffect(() => {
    return () => {
      cancelPendingRaf();
    };
  }, [cancelPendingRaf]);

  // Medir contenedor real para que en móvil vertical el mapa ocupe toda la pantalla y permita arrastrar de polo a polo
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const w = el.clientWidth || 1200;
      const h = el.clientHeight || 600;
      setViewport((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      setViewportMeasured(true);
    };
    update();

    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Escala mínima que cubre completamente el contenedor sin bandas vacías ni pantallas blancas
  const minZoom = useMemo(() => {
    const scaleX = viewport.width / MAP_WIDTH;
    const scaleY = viewport.height / MAP_HEIGHT;
    return Math.max(scaleX, scaleY, 0.5);
  }, [viewport]);

  const maxZoom = useMemo(() => Math.max(minZoom * MAX_ZOOM, 6), [minZoom]);

  const clamp = useCallback(
    (x: number, y: number, k: number) => {
      const ck = Math.max(minZoom, Math.min(maxZoom, Number.isFinite(k) ? k : minZoom));
      const scaledW = MAP_WIDTH * ck;
      const scaledH = MAP_HEIGHT * ck;
      const minX = viewport.width - scaledW;
      const minY = viewport.height - scaledH;
      const cx =
        scaledW <= viewport.width
          ? (viewport.width - scaledW) / 2
          : Math.max(minX, Math.min(0, Number.isFinite(x) ? x : 0));
      const cy =
        scaledH <= viewport.height
          ? (viewport.height - scaledH) / 2
          : Math.max(minY, Math.min(0, Number.isFinite(y) ? y : 0));
      return { x: cx, y: cy, k: ck };
    },
    [minZoom, maxZoom, viewport],
  );

  // Reajustar encuadre al cambiar tamaño de pantalla (p. ej. rotar el móvil)
  useEffect(() => {
    commitTransform((prev) => {
      const k = Math.max(prev.k, minZoom);
      if (prev.k === 1 && prev.x === 0 && prev.y === 0) {
        const initX = (viewport.width - MAP_WIDTH * minZoom) / 2;
        const initY = (viewport.height - MAP_HEIGHT * minZoom) / 2;
        return clamp(initX, initY, minZoom);
      }
      return clamp(prev.x, prev.y, k);
    });
  }, [minZoom, viewport, clamp, commitTransform]);

  const projection = useMemo(
    () => geoEquirectangular().fitSize([MAP_WIDTH, MAP_HEIGHT], { type: 'Sphere' }),
    [],
  );

  const pathGen = useMemo(() => geoPath(projection), [projection]);
  const graticulePath = useMemo(() => pathGen(geoGraticule().step([30, 30])()) || '', [pathGen]);

  const publishedIsoSet = useMemo(
    () =>
      new Set(
        articles
          .filter((a) => a.status === 'Publicado' && a.iso3)
          .map((a) => a.iso3!.toUpperCase()),
      ),
    [articles],
  );

  const progressIsoSet = useMemo(
    () =>
      new Set(
        articles
          .filter((a) => a.status === 'En investigación' && a.iso3)
          .map((a) => a.iso3!.toUpperCase()),
      ),
    [articles],
  );

  const themeIsoSet = useMemo(() => {
    if (!activeTheme) return null;
    return new Set(
      articles
        .filter((a) => a.iso3 && a.historicalThemes.includes(activeTheme))
        .map((a) => a.iso3!.toUpperCase()),
    );
  }, [articles, activeTheme]);

  const hydroPaths2D = useMemo(() => {
    if (!showHydrology || !hydrology) return { rivers: [] as string[], lakes: [] as string[] };
    const rivers = hydrology.rivers
      .map((r) => pathGen({ type: 'Feature', properties: {}, geometry: r.geometry } as never) || '')
      .filter(Boolean);
    const lakes = hydrology.lakes
      .map((l) => pathGen({ type: 'Feature', properties: {}, geometry: l.geometry } as never) || '')
      .filter(Boolean);
    return { rivers, lakes };
  }, [showHydrology, hydrology, pathGen]);

  const historicalRoutePaths2D = useMemo(() => {
    if (!showHistoricalRoutes) return [];
    const list: { id: string; color: string; d: string }[] = [];
    for (const route of historicalRoutes) {
      for (let i = 0; i < route.points.length - 1; i++) {
        const interp = geoInterpolate(route.points[i], route.points[i + 1]);
        const coords: [number, number][] = [];
        for (let s = 0; s <= 24; s++) coords.push(interp(s / 24));
        const d =
          pathGen({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: coords },
          } as never) || '';
        if (d) list.push({ id: `${route.id}-${i}`, color: route.color, d });
      }
    }
    return list;
  }, [showHistoricalRoutes, historicalRoutes, pathGen]);

  const arcPaths2D = useMemo(() => {
    return arcs
      .map((arc) => {
        const interp = geoInterpolate([arc.startLng, arc.startLat], [arc.endLng, arc.endLat]);
        const coords: [number, number][] = [];
        for (let i = 0; i <= 28; i++) {
          coords.push(interp(i / 28));
        }
        const d =
          pathGen({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: coords },
          } as never) || '';
        return { ...arc, d };
      })
      .filter((a) => Boolean(a.d));
  }, [arcs, pathGen]);

  const countryPaths = useMemo(
    () =>
      countries
        .map((feature) => ({
          feature,
          d: pathGen(feature as never) || '',
        }))
        .filter((item) => Boolean(item.d)),
    [countries, pathGen],
  );

  const focusPlace2D = useCallback(
    (place: SelectedPlace) => {
      const pt = projection([place.lng, place.lat]);
      if (!pt) return;
      cancelPendingRaf();
      const mult =
        place.featureType === 'Continente' || place.featureType === 'Océano'
          ? 1.5
          : place.featureType === 'Isla' ||
              (place.featureType === 'País' && place.pop && place.pop < 500_000)
            ? 7.5
            : place.featureType === 'País' && place.pop && place.pop < 8_000_000
              ? 4.8
              : 3.0;
      const targetK = Math.min(maxZoom, minZoom * mult);
      const nextX = viewport.width / 2 - pt[0] * targetK;
      const nextY = viewport.height / 2 - pt[1] * targetK;
      commitTransform(clamp(nextX, nextY, targetK));
    },
    [projection, minZoom, maxZoom, viewport, clamp, cancelPendingRaf, commitTransform],
  );

  const focusPlace2DRef = useRef(focusPlace2D);
  focusPlace2DRef.current = focusPlace2D;

  useEffect(() => {
    controllerRef.current = {
      zoomIn: () => {
        cancelPendingRaf();
        commitTransform((prev) => {
          const k = Math.min(maxZoom, prev.k * 1.4);
          const ratio = k / prev.k;
          const x = viewport.width / 2 - (viewport.width / 2 - prev.x) * ratio;
          const y = viewport.height / 2 - (viewport.height / 2 - prev.y) * ratio;
          return clamp(x, y, k);
        });
      },
      zoomOut: () => {
        cancelPendingRaf();
        commitTransform((prev) => {
          const k = Math.max(minZoom, prev.k / 1.4);
          const ratio = k / prev.k;
          const x = viewport.width / 2 - (viewport.width / 2 - prev.x) * ratio;
          const y = viewport.height / 2 - (viewport.height / 2 - prev.y) * ratio;
          return clamp(x, y, k);
        });
      },
      resetView: () => {
        cancelPendingRaf();
        const initX = (viewport.width - MAP_WIDTH * minZoom) / 2;
        const initY = (viewport.height - MAP_HEIGHT * minZoom) / 2;
        commitTransform(clamp(initX, initY, minZoom));
      },
      focusPlace: focusPlace2D,
    };
    return () => {
      controllerRef.current = null;
    };
  }, [controllerRef, focusPlace2D, clamp, minZoom, maxZoom, viewport, cancelPendingRaf, commitTransform]);

  // Enfocar una vez que el viewport real está medido y solo cuando cambia selectedPlace (no al redimensionar)
  useEffect(() => {
    if (!selectedPlace) {
      lastFocusedKeyRef.current = null;
      return;
    }
    if (!viewportMeasured) return;
    const key = `${selectedPlace.category}:${selectedPlace.id}`;
    if (lastFocusedKeyRef.current === key) return;
    lastFocusedKeyRef.current = key;
    focusPlace2DRef.current(selectedPlace);
  }, [selectedPlace, viewportMeasured]);

  // Rueda del ratón no pasiva centrada en el cursor (mutación directa en DOM a 60/120 FPS)
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;

      const prev = transformRef.current;
      const nextK = Math.max(minZoom, Math.min(maxZoom, prev.k * factor));
      const ratio = nextK / prev.k;
      const nextX = cx - (cx - prev.x) * ratio;
      const nextY = cy - (cy - prev.y) * ratio;
      scheduleTransform(clamp(nextX, nextY, nextK));
    };

    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [minZoom, maxZoom, clamp, scheduleTransform]);

  // Factor relativo de zoom respecto a la vista completa (para etiquetas progresivas coherentes en móvil y escritorio)
  const relativeZoom = Math.max(1, transform.k / Math.max(0.01, minZoom));
  const equivAltitude = useMemo(() => 2.5 / relativeZoom, [relativeZoom]);

  const visibleLabels2D = useMemo(() => {
    if (!showLabels) return [];

    type LabelItem2D = {
      key: string;
      name: string;
      x: number;
      y: number;
      priority: number;
      kind: 'continent' | 'ocean' | 'sea' | 'country' | 'capital' | 'feature';
      isPublished: boolean;
      place: SelectedPlace;
    };

    const candidates: LabelItem2D[] = [];

    if (relativeZoom >= 1.25) {
      const maxRank = relativeZoom < 2.1 ? 2 : relativeZoom < 3.4 ? 4 : 9;
      for (const c of countries) {
        const p = c.properties;
        if (p.iso3 === 'ATA') continue;
        const isPub = publishedIsoSet.has(p.iso3?.toUpperCase());
        const isSel = selectedPlace?.iso3?.toUpperCase() === p.iso3?.toUpperCase();
        if (!isPub && !isSel && p.labelRank > maxRank) continue;

        const pt = projection([p.lng, p.lat]);
        if (!pt) continue;
        const place = countryToSelectedPlace(p, articles);
        candidates.push({
          key: `country-${p.id}`,
          name: p.name,
          x: pt[0],
          y: pt[1],
          priority: isSel ? 100 : isPub ? 92 : 65 - p.labelRank,
          kind: 'country',
          isPublished: isPub,
          place,
        });
      }
    }

    for (const f of features) {
      const minAlt = f.minAltitude ?? 0;
      if (equivAltitude > f.maxAltitude || equivAltitude < minAlt) continue;

      const pt = projection([f.lng, f.lat]);
      if (!pt) continue;
      const place = featureToSelectedPlace(f, articles);
      const isSel = selectedPlace?.slug === f.slug && selectedPlace?.category === f.category;
      const isPub = place.status === 'Publicado';
      const kind: LabelItem2D['kind'] =
        f.category === 'continentes'
          ? 'continent'
          : f.category === 'oceanos'
            ? 'ocean'
            : f.category === 'mares' || f.category === 'golfos'
              ? 'sea'
              : f.category === 'capitales'
                ? 'capital'
                : 'feature';

      const basePrio =
        kind === 'continent' || kind === 'ocean'
          ? 80
          : kind === 'sea'
            ? 58
            : kind === 'capital'
              ? 42
              : 48;

      candidates.push({
        key: f.id,
        name: kind === 'capital' ? `• ${f.name}` : f.name,
        x: pt[0],
        y: pt[1],
        priority: isSel ? 98 : isPub ? 90 : basePrio,
        kind,
        isPublished: isPub,
        place,
      });
    }

    candidates.sort((a, b) => b.priority - a.priority);

    const minDx = 68 / transform.k;
    const minDy = 18 / transform.k;
    const accepted: LabelItem2D[] = [];

    for (const c of candidates) {
      const collides = accepted.some(
        (existing) => Math.abs(existing.x - c.x) < minDx && Math.abs(existing.y - c.y) < minDy,
      );
      if (!collides) {
        accepted.push(c);
      }
    }

    return accepted;
  }, [
    showLabels,
    relativeZoom,
    transform.k,
    equivAltitude,
    countries,
    features,
    publishedIsoSet,
    selectedPlace,
    projection,
    articles,
  ]);

  // Eventos táctiles y de ratón unificados (soporta clic/toque fiable, arrastre 1 dedo y pinch-zoom 2 dedos)
  const capturePointerSafely = (pointerId: number) => {
    if (gestureRef.current.capturedIds.has(pointerId)) return;
    try {
      svgRef.current?.setPointerCapture(pointerId);
      gestureRef.current.capturedIds.add(pointerId);
    } catch {
      // Algunos navegadores móviles lanzan si el puntero ya se liberó
    }
  };

  const beginGestureFromPointers = () => {
    const pts = Array.from(pointersRef.current.values());
    const cur = transformRef.current;
    const rect = svgRef.current?.getBoundingClientRect();

    if (pts.length === 1) {
      gestureRef.current.mode = 'pan';
      gestureRef.current.startX = pts[0].x;
      gestureRef.current.startY = pts[0].y;
      gestureRef.current.startTx = cur.x;
      gestureRef.current.startTy = cur.y;
      gestureRef.current.startK = cur.k;
      gestureRef.current.startDist = 0;
      gestureRef.current.moved = false;
      // No activar dragging ni pointerCapture aquí para que el clic/toque en <path> y <text> dispare normalmente
    } else if (pts.length >= 2 && rect) {
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      const dist = Math.hypot(dx, dy) || 1;
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      gestureRef.current.mode = 'pinch';
      gestureRef.current.startX = midX;
      gestureRef.current.startY = midY;
      gestureRef.current.startTx = cur.x;
      gestureRef.current.startTy = cur.y;
      gestureRef.current.startK = cur.k;
      gestureRef.current.startDist = dist;
      gestureRef.current.midScreenX = midX;
      gestureRef.current.midScreenY = midY;
      gestureRef.current.moved = true;
      for (const pid of pointersRef.current.keys()) {
        capturePointerSafely(pid);
      }
      setDragging(true);
    } else {
      gestureRef.current.mode = 'none';
      setDragging(false);
    }
  };

  const releasePointer = useCallback((pointerId: number) => {
    if (!pointersRef.current.has(pointerId)) return;
    pointersRef.current.delete(pointerId);
    if (gestureRef.current.capturedIds.has(pointerId)) {
      gestureRef.current.capturedIds.delete(pointerId);
      try {
        svgRef.current?.releasePointerCapture(pointerId);
      } catch {
        // El navegador suele liberar la captura automáticamente al soltar
      }
    }

    const wasMoved = gestureRef.current.moved;
    if (pointersRef.current.size > 0) {
      beginGestureFromPointers();
      gestureRef.current.moved = true;
    } else {
      gestureRef.current.mode = 'none';
      setDragging(false);
      if (wasMoved) {
        window.setTimeout(() => {
          gestureRef.current.moved = false;
        }, 60);
      }
    }
  }, []);

  // Limpiar cualquier puntero liberado fuera del SVG (evita punteros fantasma y pinch falso)
  useEffect(() => {
    const onWindowUp = (e: PointerEvent) => {
      releasePointer(e.pointerId);
    };
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);
    return () => {
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowUp);
    };
  }, [releasePointer]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    // Permitir únicamente botón primario en ratón; en táctil todos los dedos
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      pointersRef.current.clear();
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    beginGestureFromPointers();
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const g = gestureRef.current;
    if (g.mode === 'pan') {
      const pt = pointersRef.current.get(e.pointerId)!;
      const dx = pt.x - g.startX;
      const dy = pt.y - g.startY;
      if (!g.moved) {
        if (Math.hypot(dx, dy) <= DRAG_THRESHOLD_PX) return;
        g.moved = true;
        // Capturar puntero SOLO cuando el usuario realmente arrastra (> 5 px), nunca en clics simples
        capturePointerSafely(e.pointerId);
        setDragging(true);
      }
      scheduleTransform(clamp(g.startTx + dx, g.startTy + dy, g.startK));
    } else if (g.mode === 'pinch') {
      const pts = Array.from(pointersRef.current.values());
      const rect = svgRef.current?.getBoundingClientRect();
      if (pts.length < 2 || !rect) return;

      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const curMidX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const curMidY = (pts[0].y + pts[1].y) / 2 - rect.top;

      const nextK = Math.max(minZoom, Math.min(maxZoom, g.startK * (dist / g.startDist)));
      const ratio = nextK / g.startK;
      const nextX = curMidX - (g.midScreenX - g.startTx) * ratio;
      const nextY = curMidY - (g.midScreenY - g.startTy) * ratio;
      scheduleTransform(clamp(nextX, nextY, nextK));
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<SVGSVGElement>) => {
    releasePointer(e.pointerId);
  };

  const selectedIso3 = selectedPlace?.iso3?.toUpperCase() || null;

  return (
    <div
      ref={containerRef}
      style={{ touchAction: 'none' }}
      className="w-full h-full bg-[#edf3f8] relative overflow-hidden select-none touch-none"
    >
      <svg
        ref={svgRef}
        width={viewport.width}
        height={viewport.height}
        viewBox={`0 0 ${viewport.width} ${viewport.height}`}
        style={{ touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onPointerLeave={() => setHoverName(null)}
        className={`w-full h-full block touch-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        role="img"
        aria-label="Mapa geográfico interactivo en dos dimensiones"
      >
        <g
          ref={viewportGroupRef}
          transform={`translate(${transformRef.current.x}, ${transformRef.current.y}) scale(${transformRef.current.k})`}
        >
          {viewMode === 'physical' ? (
            <image
              href={withBase('/textures/earth-physical.webp', baseUrl)}
              x={0}
              y={0}
              width={MAP_WIDTH}
              height={MAP_HEIGHT}
              preserveAspectRatio="none"
            />
          ) : (
            <>
              <rect x={0} y={0} width={MAP_WIDTH} height={MAP_HEIGHT} fill="#edf3f8" />
              <path
                d={graticulePath}
                fill="none"
                stroke="#d6e1eb"
                strokeWidth={0.75}
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}

          {countryPaths.map(({ feature, d }) => {
            const iso3 = feature.properties.iso3?.toUpperCase();
            const isSelected = Boolean(selectedIso3 && iso3 === selectedIso3);
            const isThemeMatch = Boolean(themeIsoSet && iso3 && themeIsoSet.has(iso3));
            const isPublished = Boolean(iso3 && publishedIsoSet.has(iso3));
            const isProgress = Boolean(iso3 && progressIsoSet.has(iso3));

            let fill = getPoliticalCountryFill(iso3 || feature.properties.id);
            if (viewMode === 'physical') {
              fill = isSelected
                ? 'rgba(29, 59, 88, 0.52)'
                : isThemeMatch
                  ? 'rgba(29, 59, 88, 0.44)'
                  : !themeIsoSet && isPublished
                    ? 'rgba(45, 90, 60, 0.38)'
                    : !themeIsoSet && isProgress
                      ? 'rgba(138, 101, 35, 0.3)'
                      : 'rgba(255, 255, 255, 0.01)';
            } else {
              if (isSelected) fill = '#274d70';
              else if (isThemeMatch) fill = '#8eb8d9';
              else if (!themeIsoSet && isPublished) fill = '#c2dcc5';
              else if (!themeIsoSet && isProgress) fill = '#efe3c4';
            }

            const stroke = isSelected
              ? viewMode === 'physical'
                ? '#ffffff'
                : '#13283c'
              : isThemeMatch
                ? viewMode === 'physical'
                  ? '#e3f1fc'
                  : '#1d3b58'
                : !themeIsoSet && isPublished
                  ? viewMode === 'physical'
                    ? '#d8f0dc'
                    : '#1f6b43'
                  : showBorders
                    ? viewMode === 'physical'
                      ? 'rgba(255, 255, 255, 0.48)'
                      : '#948f83'
                    : 'none';

            return (
              <path
                key={feature.properties.id}
                d={d}
                fill={fill}
                stroke={stroke}
                strokeWidth={isSelected ? 1.5 : 0.75}
                vectorEffect="non-scaling-stroke"
                aria-label={feature.properties.name}
                className="cursor-pointer hover:brightness-95"
                onMouseEnter={() =>
                  setHoverName({
                    name: feature.properties.name,
                    iso2: feature.properties.iso2 || undefined,
                  })
                }
                onMouseLeave={() => setHoverName(null)}
                onClick={(e) => {
                  if (gestureRef.current.moved) return;
                  e.stopPropagation();
                  onSelectPlace(countryToSelectedPlace(feature.properties, articles));
                }}
              >
                <title>{feature.properties.name}</title>
              </path>
            );
          })}

          {/* Capa opcional de hidrografía (lagos y ríos de Natural Earth) */}
          {showHydrology && (
            <g className="pointer-events-none">
              {hydroPaths2D.lakes.map((d, i) => (
                <path
                  key={`lake-${i}`}
                  d={d}
                  fill={viewMode === 'physical' ? 'rgba(147, 205, 250, 0.45)' : '#c7dff2'}
                  stroke={viewMode === 'physical' ? 'rgba(191, 226, 255, 0.7)' : '#7ba6cb'}
                  strokeWidth={0.65}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {hydroPaths2D.rivers.map((d, i) => (
                <path
                  key={`river-${i}`}
                  d={d}
                  fill="none"
                  stroke={viewMode === 'physical' ? 'rgba(147, 205, 250, 0.8)' : '#5d90bd'}
                  strokeWidth={0.95}
                  vectorEffect="non-scaling-stroke"
                  strokeLinecap="round"
                />
              ))}
            </g>
          )}

          {/* Capa opcional de rutas históricas marítimas y comerciales */}
          {showHistoricalRoutes && historicalRoutePaths2D.length > 0 && (
            <g className="pointer-events-none">
              {historicalRoutePaths2D.map((seg) => (
                <path
                  key={seg.id}
                  d={seg.d}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={1.7}
                  vectorEffect="non-scaling-stroke"
                  strokeDasharray="6 4"
                  opacity={viewMode === 'physical' ? 0.92 : 0.78}
                />
              ))}
            </g>
          )}

          {/* Arcos geodésicos de conexiones históricas y regla de distancia */}
          {arcPaths2D.length > 0 && (
            <g className="pointer-events-none">
              {arcPaths2D.map((arc) => (
                <path
                  key={arc.id}
                  d={arc.d}
                  fill="none"
                  stroke={
                    arc.kind === 'measure'
                      ? viewMode === 'physical'
                        ? '#fbbf24'
                        : '#b45309'
                      : viewMode === 'physical'
                        ? '#a7f3d0'
                        : '#1d3b58'
                  }
                  strokeWidth={arc.kind === 'measure' ? 2.2 : 1.4}
                  vectorEffect="non-scaling-stroke"
                  strokeDasharray={arc.kind === 'measure' ? '6 4' : '4 3'}
                  opacity={arc.kind === 'measure' ? 0.95 : 0.75}
                />
              ))}
            </g>
          )}

          {/* Marcadores de medición ortodrómica (A y B) */}
          {measurePoints.map((mp, idx) => {
            const pt = projection([mp.lng, mp.lat]);
            if (!pt) return null;
            return (
              <g
                key={`measure-${idx}`}
                transform={`translate(${pt[0]}, ${pt[1]})`}
                className="pointer-events-none"
              >
                <circle
                  r={5.5 / transform.k}
                  fill="#b45309"
                  stroke="#ffffff"
                  strokeWidth={1.6 / transform.k}
                />
              </g>
            );
          })}

          {articles
            .filter((a) =>
              activeTheme
                ? a.historicalThemes.includes(activeTheme)
                : a.status === 'Publicado' || a.status === 'En investigación',
            )
            .map((a) => {
              const pt = projection([a.lng, a.lat]);
              if (!pt) return null;
              const color = activeTheme
                ? '#1d3b58'
                : a.status === 'Publicado'
                  ? '#1f6b43'
                  : '#9a6714';
              const matchingCountry = a.iso3
                ? countries.find((c) => c.properties.iso3?.toUpperCase() === a.iso3?.toUpperCase())
                : undefined;
              const matchingFeature = features.find(
                (f) => f.category === a.category && f.slug === a.slug,
              );
              const targetPlace: SelectedPlace = matchingCountry
                ? countryToSelectedPlace(matchingCountry.properties, articles)
                : matchingFeature
                  ? featureToSelectedPlace(matchingFeature, articles)
                  : {
                      id: a.id,
                      slug: a.slug,
                      name: a.title,
                      category: a.category,
                      featureType: a.featureType,
                      continent: a.continent,
                      region: a.region,
                      country: a.country,
                      iso2: a.iso2,
                      iso3: a.iso3,
                      capital: a.capital,
                      lat: a.lat,
                      lng: a.lng,
                      summary: a.summary,
                      status: a.status,
                      articleUrl: a.url,
                    };

              return (
                <g
                  key={a.id}
                  transform={`translate(${pt[0]}, ${pt[1]})`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverName({ name: a.title, iso2: a.iso2 })}
                  onMouseLeave={() => setHoverName(null)}
                  onClick={(e) => {
                    if (gestureRef.current.moved) return;
                    e.stopPropagation();
                    onSelectPlace(targetPlace);
                  }}
                >
                  <circle r={10 / transform.k} fill="transparent" />
                  <circle
                    r={7 / transform.k}
                    fill="none"
                    stroke={color}
                    strokeWidth={1.3 / transform.k}
                    opacity={0.75}
                  />
                  <circle r={3 / transform.k} fill={color} />
                </g>
              );
            })}

          {visibleLabels2D.map((item) => {
            const isOceanOrSea = item.kind === 'ocean' || item.kind === 'sea';
            const isContinent = item.kind === 'continent';
            const isCountry = item.kind === 'country';

            return (
              <text
                key={item.key}
                x={item.x}
                y={item.y}
                textAnchor="middle"
                onClick={(e) => {
                  if (gestureRef.current.moved) return;
                  e.stopPropagation();
                  onSelectPlace(item.place);
                }}
                style={{
                  fontSize: `${
                    (isContinent ? 12 : isOceanOrSea ? 11 : isCountry ? 10.5 : 9.5) / transform.k
                  }px`,
                  fontFamily:
                    isCountry || item.kind === 'capital'
                      ? '"Inter", sans-serif'
                      : '"Lora", Georgia, serif',
                  fontStyle: isOceanOrSea ? 'italic' : 'normal',
                  fontWeight: isContinent || item.isPublished ? 600 : isCountry ? 500 : 400,
                  letterSpacing: isContinent ? `${1.5 / transform.k}px` : undefined,
                  textTransform: isContinent ? 'uppercase' : 'none',
                  fill: item.isPublished
                    ? viewMode === 'physical'
                      ? '#d9f5de'
                      : '#1f492e'
                    : isOceanOrSea
                      ? viewMode === 'physical'
                        ? '#dbeafa'
                        : '#466582'
                      : isCountry
                        ? viewMode === 'physical'
                          ? '#ffffff'
                          : '#24221f'
                        : viewMode === 'physical'
                          ? '#f5f2ea'
                          : '#4b463d',
                  paintOrder: 'stroke',
                  stroke:
                    viewMode === 'physical' ? 'rgba(10,16,24,0.78)' : 'rgba(255,255,255,0.92)',
                  strokeWidth: `${2.5 / transform.k}px`,
                  cursor: 'pointer',
                }}
              >
                {item.name}
              </text>
            );
          })}
        </g>
      </svg>

      {hoverName && (
        <div className="pointer-events-none hidden sm:inline-flex fixed bottom-6 left-1/2 -translate-x-1/2 z-20 items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/92 backdrop-blur-md shadow-md text-xs text-ink">
          {hoverName.iso2 && (
            <img
              src={withBase(`/flags/${hoverName.iso2.toLowerCase()}.svg`, baseUrl)}
              alt=""
              width={18}
              height={13}
              className="orbis-flag h-3.5 w-auto"
            />
          )}
          <span className="font-medium">{hoverName.name}</span>
        </div>
      )}
    </div>
  );
};
