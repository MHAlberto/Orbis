import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  onZoomChange: (zoom: number) => void;
  controllerRef: React.RefObject<GlobeController | null>;
}

const MAP_WIDTH = 1200;
const MAP_HEIGHT = 600;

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
  onZoomChange,
  controllerRef,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [transform, setTransform] = useState({ x: 0, y: 0, k: 1.1 });
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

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

  const focusPlace2D = (place: SelectedPlace) => {
    const pt = projection([place.lng, place.lat]);
    if (!pt) return;
    const targetK =
      place.featureType === 'Continente' || place.featureType === 'Océano'
        ? 1.5
        : place.featureType === 'País' && place.pop && place.pop < 8_000_000
          ? 5.5
          : 3.4;

    const nextX = MAP_WIDTH / 2 - pt[0] * targetK;
    const nextY = MAP_HEIGHT / 2 - pt[1] * targetK;
    setTransform({ x: nextX, y: nextY, k: targetK });
    onZoomChange(targetK);
  };

  useEffect(() => {
    controllerRef.current = {
      zoomIn: () => {
        setTransform((prev) => {
          const k = Math.min(12, prev.k * 1.4);
          const ratio = k / prev.k;
          const x = MAP_WIDTH / 2 - (MAP_WIDTH / 2 - prev.x) * ratio;
          const y = MAP_HEIGHT / 2 - (MAP_HEIGHT / 2 - prev.y) * ratio;
          onZoomChange(k);
          return { x, y, k };
        });
      },
      zoomOut: () => {
        setTransform((prev) => {
          const k = Math.max(1, prev.k / 1.4);
          const ratio = k / prev.k;
          const x = MAP_WIDTH / 2 - (MAP_WIDTH / 2 - prev.x) * ratio;
          const y = MAP_HEIGHT / 2 - (MAP_HEIGHT / 2 - prev.y) * ratio;
          onZoomChange(k);
          return { x, y, k };
        });
      },
      resetView: () => {
        setTransform({ x: 0, y: 0, k: 1.05 });
        onZoomChange(1.05);
      },
      focusPlace: focusPlace2D,
    };
    return () => {
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projection]);

  useEffect(() => {
    if (selectedPlace) {
      focusPlace2D(selectedPlace);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPlace]);

  // Equivalencia aproximada entre zoom 2D y altitud 3D para etiquetas progresivas
  const equivAltitude = useMemo(() => 2.6 / Math.max(1, transform.k), [transform.k]);

  // Etiquetas unificadas con control de colisión en espacio de pantalla para evitar superposiciones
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

    // 1. Países visibles según nivel de zoom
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

    // 2. Accidentes geográficos progresivos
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

    // Filtrado por caja delimitadora en píxeles de pantalla (desescalado por k)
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
  }, [showLabels, transform.k, equivAltitude, countries, features, publishedIsoSet, selectedPlace, projection, articles]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-interactive="true"]')) return;
    setDragging(true);
    dragOrigin.current = {
      x: e.clientX,
      y: e.clientY,
      tx: transform.x,
      ty: transform.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || !dragOrigin.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = MAP_WIDTH / rect.width;
    const scaleY = MAP_HEIGHT / rect.height;
    const dx = (e.clientX - dragOrigin.current.x) * scaleX;
    const dy = (e.clientY - dragOrigin.current.y) * scaleY;
    setTransform((prev) => ({
      ...prev,
      x: dragOrigin.current!.tx + dx,
      y: dragOrigin.current!.ty + dy,
    }));
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragOrigin.current = null;
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    setTransform((prev) => {
      const k = Math.max(1, Math.min(12, prev.k * factor));
      const ratio = k / prev.k;
      const x = MAP_WIDTH / 2 - (MAP_WIDTH / 2 - prev.x) * ratio;
      const y = MAP_HEIGHT / 2 - (MAP_HEIGHT / 2 - prev.y) * ratio;
      onZoomChange(k);
      return { x, y, k };
    });
  };

  const selectedIso3 = selectedPlace?.iso3?.toUpperCase() || null;

  return (
    <div className="w-full h-full bg-[#eef3f7] relative overflow-hidden select-none">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        preserveAspectRatio="xMidYMid slice"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className={`w-full h-full block ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        role="img"
        aria-label="Mapa geográfico interactivo en dos dimensiones"
      >
        <g
          transform={`translate(${transform.x}, ${transform.y}) scale(${transform.k})`}
          style={{ transition: dragging ? 'none' : 'transform 0.35s cubic-bezier(0.16, 1, 0.3, 1)' }}
        >
          {/* Fondo oceánico político o textura física alineada equirectangularmente */}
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

          {/* Países y fronteras internacionales */}
          {countryPaths.map(({ feature, d }) => {
            const iso3 = feature.properties.iso3?.toUpperCase();
            const isSelected = Boolean(selectedIso3 && iso3 === selectedIso3);
            const isPublished = Boolean(iso3 && publishedIsoSet.has(iso3));
            const isProgress = Boolean(iso3 && progressIsoSet.has(iso3));
            const isHovered = hoveredId === feature.properties.id;

            let fill = getPoliticalCountryFill(iso3 || feature.properties.id);
            if (viewMode === 'physical') {
              fill = isSelected
                ? 'rgba(29, 59, 88, 0.5)'
                : isPublished
                  ? 'rgba(45, 90, 60, 0.38)'
                  : isProgress
                    ? 'rgba(138, 101, 35, 0.3)'
                    : isHovered
                      ? 'rgba(255, 255, 255, 0.22)'
                      : 'rgba(255, 255, 255, 0.01)';
            } else {
              if (isSelected) fill = '#274d70';
              else if (isPublished) fill = isHovered ? '#b7d2b9' : '#c9decb';
              else if (isProgress) fill = isHovered ? '#e8d9b0' : '#efe3c4';
              else if (isHovered) fill = '#dde6ef';
            }

            const stroke = isSelected
              ? viewMode === 'physical'
                ? '#ffffff'
                : '#13283c'
              : isPublished
                ? viewMode === 'physical'
                  ? '#d8f0dc'
                  : '#2d5a3c'
                : showBorders
                  ? viewMode === 'physical'
                    ? 'rgba(255, 255, 255, 0.48)'
                    : '#8d887c'
                  : 'none';

            return (
              <path
                key={feature.properties.id}
                d={d}
                fill={fill}
                stroke={stroke}
                strokeWidth={(isSelected ? 1.2 : 0.55) / transform.k}
                data-interactive="true"
                className="cursor-pointer transition-colors"
                onMouseEnter={() => setHoveredId(feature.properties.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPlace(countryToSelectedPlace(feature.properties, articles));
                }}
              />
            );
          })}

          {/* Marcadores de artículos publicados / en investigación */}
          {articles
            .filter((a) => a.status === 'Publicado' || a.status === 'En investigación')
            .map((a) => {
              const pt = projection([a.lng, a.lat]);
              if (!pt) return null;
              const color = a.status === 'Publicado' ? '#2d5a3c' : '#7a5a1e';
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

          {/* Etiquetas progresivas sin superposición */}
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
                data-interactive="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPlace(item.place);
                }}
                style={{
                  fontSize: `${
                    (isContinent ? 11 : isOceanOrSea ? 10 : isCountry ? 9.5 : 8.5) / transform.k
                  }px`,
                  fontFamily: isCountry || item.kind === 'capital'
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
                  stroke: viewMode === 'physical' ? 'rgba(10,16,24,0.78)' : 'rgba(255,255,255,0.92)',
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
    </div>
  );
};
