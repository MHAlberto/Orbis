import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { geoEquirectangular, geoGraticule, geoPath } from 'd3-geo';
import type {
  ArticleSummary,
  CountryGeoFeature,
  GeographicFeature,
  SelectedPlace,
} from '@/types/atlas';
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
  selectedPlace: SelectedPlace | null;
  baseUrl: string;
  onSelectPlace: (place: SelectedPlace) => void;
  controllerRef: React.RefObject<GlobeController | null>;
}

const MAP_WIDTH = 1200;
const MAP_HEIGHT = 600;
const MIN_ZOOM = 1;
const MAX_ZOOM = 10;

/**
 * Restringe estrictamente la transformación (x, y, k) para que el mapa 2D
 * jamás pueda desplazarse fuera del encuadre ni dejar la pantalla en blanco.
 */
function clampTransform(x: number, y: number, k: number): { x: number; y: number; k: number } {
  const clampedK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number.isFinite(k) ? k : 1));
  const minX = MAP_WIDTH - MAP_WIDTH * clampedK;
  const minY = MAP_HEIGHT - MAP_HEIGHT * clampedK;
  const clampedX = Math.max(minX, Math.min(0, Number.isFinite(x) ? x : 0));
  const clampedY = Math.max(minY, Math.min(0, Number.isFinite(y) ? y : 0));
  return { x: clampedX, y: clampedY, k: clampedK };
}

export const Map2DFallback: React.FC<Map2DFallbackProps> = ({
  countries,
  features,
  articles,
  viewMode,
  showBorders,
  showLabels,
  selectedPlace,
  baseUrl,
  onSelectPlace,
  controllerRef,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [transform, setTransform] = useState(() => clampTransform(0, 0, 1));
  const [dragging, setDragging] = useState(false);
  const [hoverName, setHoverName] = useState<{ name: string; iso2?: string } | null>(null);
  const dragOrigin = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(
    null,
  );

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

  // Geometrías vectoriales cacheadas una sola vez (solo 110m, cero bloqueos de DOM)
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
      const targetK =
        place.featureType === 'Continente' || place.featureType === 'Océano'
          ? 1.5
          : place.featureType === 'País' && place.pop && place.pop < 8_000_000
            ? 5.2
            : 3.2;

      const nextX = MAP_WIDTH / 2 - pt[0] * targetK;
      const nextY = MAP_HEIGHT / 2 - pt[1] * targetK;
      setTransform(clampTransform(nextX, nextY, targetK));
    },
    [projection],
  );

  useEffect(() => {
    controllerRef.current = {
      zoomIn: () => {
        setTransform((prev) => {
          const k = Math.min(MAX_ZOOM, prev.k * 1.4);
          const ratio = k / prev.k;
          const x = MAP_WIDTH / 2 - (MAP_WIDTH / 2 - prev.x) * ratio;
          const y = MAP_HEIGHT / 2 - (MAP_HEIGHT / 2 - prev.y) * ratio;
          return clampTransform(x, y, k);
        });
      },
      zoomOut: () => {
        setTransform((prev) => {
          const k = Math.max(MIN_ZOOM, prev.k / 1.4);
          const ratio = k / prev.k;
          const x = MAP_WIDTH / 2 - (MAP_WIDTH / 2 - prev.x) * ratio;
          const y = MAP_HEIGHT / 2 - (MAP_HEIGHT / 2 - prev.y) * ratio;
          return clampTransform(x, y, k);
        });
      },
      resetView: () => {
        setTransform(clampTransform(0, 0, 1));
      },
      focusPlace: focusPlace2D,
    };
    return () => {
      controllerRef.current = null;
    };
  }, [controllerRef, focusPlace2D]);

  useEffect(() => {
    if (selectedPlace) {
      focusPlace2D(selectedPlace);
    }
  }, [selectedPlace, focusPlace2D]);

  // Evento wheel nativo no-pasivo para hacer zoom centrado en el cursor sin pantallazos
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const svgX = ((e.clientX - rect.left) / rect.width) * MAP_WIDTH;
      const svgY = ((e.clientY - rect.top) / rect.height) * MAP_HEIGHT;
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;

      setTransform((prev) => {
        const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.k * factor));
        const ratio = nextK / prev.k;
        const nextX = svgX - (svgX - prev.x) * ratio;
        const nextY = svgY - (svgY - prev.y) * ratio;
        return clampTransform(nextX, nextY, nextK);
      });
    };

    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  const equivAltitude = useMemo(() => 2.5 / Math.max(1, transform.k), [transform.k]);

  // Etiquetas unificadas con control de colisión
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

    if (transform.k >= 1.35) {
      const maxRank = transform.k < 2.2 ? 2 : transform.k < 3.6 ? 4 : 9;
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

    const minDx = 54 / transform.k;
    const minDy = 15 / transform.k;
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
    transform.k,
    equivAltitude,
    countries,
    features,
    publishedIsoSet,
    selectedPlace,
    projection,
    articles,
  ]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    setDragging(true);
    dragOrigin.current = {
      x: e.clientX,
      y: e.clientY,
      tx: transform.x,
      ty: transform.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || !dragOrigin.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const rawDx = e.clientX - dragOrigin.current.x;
    const rawDy = e.clientY - dragOrigin.current.y;
    if (Math.abs(rawDx) > 3 || Math.abs(rawDy) > 3) {
      dragOrigin.current.moved = true;
    }

    const scaleX = MAP_WIDTH / rect.width;
    const scaleY = MAP_HEIGHT / rect.height;
    setTransform((prev) =>
      clampTransform(
        dragOrigin.current!.tx + rawDx * scaleX,
        dragOrigin.current!.ty + rawDy * scaleY,
        prev.k,
      ),
    );
  };

  const handlePointerUp = () => {
    setDragging(false);
    // Dejar un tick antes de limpiar para que el onClick sepa si hubo arrastre
    window.setTimeout(() => {
      dragOrigin.current = null;
    }, 0);
  };

  const selectedIso3 = selectedPlace?.iso3?.toUpperCase() || null;

  return (
    <div className="w-full h-full bg-[#edf3f8] relative overflow-hidden select-none">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => setHoverName(null)}
        className={`w-full h-full block ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        role="img"
        aria-label="Mapa geográfico interactivo en dos dimensiones"
      >
        {/* Sin CSS transition en <g>: evita la expulsión de tiles GPU y pantallazos en blanco */}
        <g transform={`translate(${transform.x}, ${transform.y}) scale(${transform.k})`}>
          {viewMode === 'physical' ? (
            <image
              href={withBase('/textures/earth-physical.jpg', baseUrl)}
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
                strokeWidth={0.6 / transform.k}
              />
            </>
          )}

          {countryPaths.map(({ feature, d }) => {
            const iso3 = feature.properties.iso3?.toUpperCase();
            const isSelected = Boolean(selectedIso3 && iso3 === selectedIso3);
            const isPublished = Boolean(iso3 && publishedIsoSet.has(iso3));
            const isProgress = Boolean(iso3 && progressIsoSet.has(iso3));

            let fill = getPoliticalCountryFill(iso3 || feature.properties.id);
            if (viewMode === 'physical') {
              fill = isSelected
                ? 'rgba(29, 59, 88, 0.52)'
                : isPublished
                  ? 'rgba(45, 90, 60, 0.38)'
                  : isProgress
                    ? 'rgba(138, 101, 35, 0.3)'
                    : 'rgba(255, 255, 255, 0.01)';
            } else {
              if (isSelected) fill = '#274d70';
              else if (isPublished) fill = '#c2dcc5';
              else if (isProgress) fill = '#efe3c4';
            }

            const stroke = isSelected
              ? viewMode === 'physical'
                ? '#ffffff'
                : '#13283c'
              : isPublished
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
                strokeWidth={(isSelected ? 1.2 : 0.55) / transform.k}
                className="cursor-pointer hover:brightness-95"
                onMouseEnter={() =>
                  setHoverName({
                    name: feature.properties.name,
                    iso2: feature.properties.iso2 || undefined,
                  })
                }
                onClick={(e) => {
                  if (dragOrigin.current?.moved) return;
                  e.stopPropagation();
                  onSelectPlace(countryToSelectedPlace(feature.properties, articles));
                }}
              />
            );
          })}

          {articles
            .filter((a) => a.status === 'Publicado' || a.status === 'En investigación')
            .map((a) => {
              const pt = projection([a.lng, a.lat]);
              if (!pt) return null;
              const color = a.status === 'Publicado' ? '#1f6b43' : '#9a6714';
              return (
                <g
                  key={a.id}
                  transform={`translate(${pt[0]}, ${pt[1]})`}
                  className="pointer-events-none"
                >
                  <circle
                    r={6 / transform.k}
                    fill="none"
                    stroke={color}
                    strokeWidth={1.1 / transform.k}
                    opacity={0.75}
                  />
                  <circle r={2.4 / transform.k} fill={color} />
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
                  if (dragOrigin.current?.moved) return;
                  e.stopPropagation();
                  onSelectPlace(item.place);
                }}
                style={{
                  fontSize: `${
                    (isContinent ? 11 : isOceanOrSea ? 10 : isCountry ? 9.5 : 8.5) / transform.k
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
                  strokeWidth: `${2.2 / transform.k}px`,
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
        <div className="pointer-events-none fixed bottom-6 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/92 backdrop-blur-md shadow-md text-xs text-ink">
          {hoverName.iso2 && (
            <span className={`fi fi-${hoverName.iso2.toLowerCase()} orbis-flag text-xs`} />
          )}
          <span className="font-medium">{hoverName.name}</span>
        </div>
      )}
    </div>
  );
};
