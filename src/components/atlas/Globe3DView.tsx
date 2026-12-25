import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ArticleSummary,
  CountryGeoFeature,
  GeographicFeature,
  SelectedPlace,
} from '@/types/atlas';
import {
  angularDistanceDeg,
  countryToSelectedPlace,
  featureToSelectedPlace,
  getFocusAltitude,
  getPoliticalCountryFill,
} from '@/lib/atlas-utils';
import { createPoliticalOceanTexture } from '@/lib/webgl';
import { withBase } from '@/lib/paths';

export interface GlobeController {
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
  focusPlace: (place: SelectedPlace) => void;
}

interface LabelDatum {
  id: string;
  name: string;
  lat: number;
  lng: number;
  kind: 'continent' | 'ocean' | 'sea' | 'country' | 'capital' | 'feature';
  status: 'Publicado' | 'En investigación' | 'Pendiente';
  place: SelectedPlace;
}

interface Globe3DViewProps {
  countries: CountryGeoFeature[];
  features: GeographicFeature[];
  articles: ArticleSummary[];
  viewMode: 'political' | 'physical';
  showBorders: boolean;
  showLabels: boolean;
  selectedPlace: SelectedPlace | null;
  baseUrl: string;
  onSelectPlace: (place: SelectedPlace) => void;
  onCameraChange: (altitude: number) => void;
  onWebGLError: () => void;
  controllerRef: React.RefObject<GlobeController | null>;
}

const INITIAL_POV = { lat: 18, lng: -42, altitude: 2.35 };

export const Globe3DView: React.FC<Globe3DViewProps> = ({
  countries,
  features,
  articles,
  viewMode,
  showBorders,
  showLabels,
  selectedPlace,
  baseUrl,
  onSelectPlace,
  onCameraChange,
  onWebGLError,
  controllerRef,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const globeRef = useRef<any>(null);
  const politicalTexRef = useRef<string>('');
  const [ready, setReady] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [cameraState, setCameraState] = useState({
    lat: INITIAL_POV.lat,
    lng: INITIAL_POV.lng,
    altitude: INITIAL_POV.altitude,
  });

  // Mantener referencias estables para los handlers del globo
  const articlesRef = useRef(articles);
  articlesRef.current = articles;
  const onSelectRef = useRef(onSelectPlace);
  onSelectRef.current = onSelectPlace;
  const onCameraChangeRef = useRef(onCameraChange);
  onCameraChangeRef.current = onCameraChange;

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

  // Inicialización diferida de Globe.gl en cliente
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    let throttleTimer: number | null = null;

    async function init() {
      try {
        const [{ default: Globe }] = await Promise.all([import('globe.gl')]);
        if (cancelled || !container) return;

        politicalTexRef.current = createPoliticalOceanTexture();

        const globe = new Globe(container, {
          rendererConfig: { antialias: true, alpha: false, powerPreference: 'high-performance' },
        });

        globe
          .backgroundColor('#ffffff')
          .globeImageUrl(politicalTexRef.current)
          .showAtmosphere(true)
          .atmosphereColor('#8fa9c2')
          .atmosphereAltitude(0.11)
          .polygonAltitude(0.006)
          .polygonsTransitionDuration(240)
          .polygonSideColor(() => 'rgba(120, 128, 138, 0.14)')
          .htmlTransitionDuration(180);

        const renderer = globe.renderer();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

        // Iluminación ambiental suave para evitar sombras duras en estética blanca
        const scene = globe.scene();
        scene.children.forEach((child) => {
          if (child.type === 'AmbientLight') {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (child as any).intensity = 1.65;
          }
          if (child.type === 'DirectionalLight') {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (child as any).intensity = 0.65;
          }
        });

        const controls = globe.controls();
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.rotateSpeed = 0.65;
        controls.zoomSpeed = 0.85;
        controls.minDistance = 118;
        controls.maxDistance = 520;

        // Ajustar tamaño al contenedor
        const updateSize = () => {
          if (!container) return;
          const { clientWidth, clientHeight } = container;
          if (clientWidth > 0 && clientHeight > 0) {
            globe.width(clientWidth).height(clientHeight);
          }
        };
        updateSize();

        resizeObserver = new ResizeObserver(updateSize);
        resizeObserver.observe(container);

        globe.pointOfView(INITIAL_POV, 0);

        // Escuchar cambios de cámara con throttling para etiquetas progresivas y LOD
        const handleControlsChange = () => {
          if (throttleTimer !== null) return;
          throttleTimer = window.setTimeout(() => {
            throttleTimer = null;
            if (!globeRef.current) return;
            const pov = globeRef.current.pointOfView();
            const alt = Number((pov.altitude ?? INITIAL_POV.altitude).toFixed(2));
            const lat = Math.round((pov.lat ?? 0) * 2) / 2;
            const lng = Math.round((pov.lng ?? 0) * 2) / 2;

            setCameraState((prev) => {
              if (
                Math.abs(prev.altitude - alt) < 0.06 &&
                Math.abs(prev.lat - lat) < 4 &&
                Math.abs(prev.lng - lng) < 4
              ) {
                return prev;
              }
              return { lat, lng, altitude: alt };
            });
            onCameraChangeRef.current(alt);
          }, 180);
        };

        controls.addEventListener('change', handleControlsChange);

        globe
          .onPolygonHover((poly: object | null) => {
            const f = poly as CountryGeoFeature | null;
            setHoveredId(f?.properties?.id ?? null);
            container.style.cursor = f ? 'pointer' : 'grab';
          })
          .onPolygonClick((poly: object) => {
            const f = poly as CountryGeoFeature;
            if (!f?.properties) return;
            const place = countryToSelectedPlace(f.properties, articlesRef.current);
            onSelectRef.current(place);
          });

        globeRef.current = globe;

        controllerRef.current = {
          zoomIn: () => {
            const pov = globe.pointOfView();
            const nextAlt = Math.max(0.32, (pov.altitude ?? 2) * 0.72);
            globe.pointOfView({ ...pov, altitude: nextAlt }, 450);
          },
          zoomOut: () => {
            const pov = globe.pointOfView();
            const nextAlt = Math.min(3.6, (pov.altitude ?? 2) * 1.38);
            globe.pointOfView({ ...pov, altitude: nextAlt }, 450);
          },
          resetView: () => {
            globe.pointOfView(INITIAL_POV, 850);
          },
          focusPlace: (place: SelectedPlace) => {
            globe.pointOfView(
              {
                lat: place.lat,
                lng: place.lng,
                altitude: getFocusAltitude(place),
              },
              950,
            );
          },
        };

        setReady(true);
      } catch (err) {
        console.warn('No se pudo inicializar WebGL para Globe.gl, activando vista 2D:', err);
        if (!cancelled) onWebGLError();
      }
    }

    init();

    return () => {
      cancelled = true;
      if (throttleTimer !== null) window.clearTimeout(throttleTimer);
      resizeObserver?.disconnect();
      controllerRef.current = null;
      if (globeRef.current) {
        try {
          globeRef.current._destructor?.();
        } catch {
          // noop
        }
        globeRef.current = null;
      }
    };
  }, [baseUrl, controllerRef, onWebGLError]);

  // Centrar cámara cuando cambia el lugar seleccionado
  useEffect(() => {
    if (!ready || !selectedPlace || !globeRef.current) return;
    globeRef.current.pointOfView(
      {
        lat: selectedPlace.lat,
        lng: selectedPlace.lng,
        altitude: getFocusAltitude(selectedPlace),
      },
      950,
    );
  }, [ready, selectedPlace]);

  // Alternar vista política / física con carga diferida de textura física
  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe) return;

    if (viewMode === 'physical') {
      globe
        .globeImageUrl(withBase('/textures/earth-physical.jpg', baseUrl))
        .bumpImageUrl(withBase('/textures/earth-topology.png', baseUrl));
    } else {
      globe
        .globeImageUrl(politicalTexRef.current)
        .bumpImageUrl(null);
    }
  }, [ready, viewMode, baseUrl]);

  // Actualizar polígonos de países, fronteras y estados resaltados
  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe) return;

    const selectedIso3 = selectedPlace?.iso3?.toUpperCase() || null;

    const validCountries = countries.filter(
      (f) => f && f.geometry && Array.isArray(f.geometry.coordinates) && f.geometry.coordinates.length > 0,
    );

    globe
      .polygonsData(validCountries)
      .polygonGeoJsonGeometry((d: object) => (d as CountryGeoFeature).geometry)
      .polygonAltitude((d: object) => {
        const f = d as CountryGeoFeature;
        const iso3 = f.properties.iso3?.toUpperCase();
        if (selectedIso3 && iso3 === selectedIso3) return 0.022;
        if (hoveredId && f.properties.id === hoveredId) return 0.011;
        return 0.0055;
      })
      .polygonCapColor((d: object) => {
        const f = d as CountryGeoFeature;
        const iso3 = f.properties.iso3?.toUpperCase();
        const isSelected = Boolean(selectedIso3 && iso3 === selectedIso3);
        const isHovered = Boolean(hoveredId && f.properties.id === hoveredId);
        const isPublished = Boolean(iso3 && publishedIsoSet.has(iso3));
        const isProgress = Boolean(iso3 && progressIsoSet.has(iso3));

        if (viewMode === 'physical') {
          if (isSelected) return 'rgba(29, 59, 88, 0.56)';
          if (isPublished) return 'rgba(45, 90, 60, 0.42)';
          if (isProgress) return 'rgba(138, 101, 35, 0.34)';
          if (isHovered) return 'rgba(255, 255, 255, 0.24)';
          return 'rgba(255, 255, 255, 0.02)';
        }

        // Vista política minimalista
        if (isSelected) return '#274d70';
        if (isPublished) return isHovered ? '#b7d2b9' : '#c9decb';
        if (isProgress) return isHovered ? '#e8d9b0' : '#efe3c4';
        if (isHovered) return '#dde6ef';
        return getPoliticalCountryFill(iso3 || f.properties.id);
      })
      .polygonStrokeColor((d: object) => {
        const f = d as CountryGeoFeature;
        const iso3 = f.properties.iso3?.toUpperCase();
        if (selectedIso3 && iso3 === selectedIso3) {
          return viewMode === 'physical' ? '#ffffff' : '#13283c';
        }
        if (iso3 && publishedIsoSet.has(iso3)) {
          return viewMode === 'physical' ? '#d8f0dc' : '#2d5a3c';
        }
        if (!showBorders) return 'rgba(0, 0, 0, 0)';
        return viewMode === 'physical' ? 'rgba(255, 255, 255, 0.45)' : '#8d887c';
      });
  }, [
    ready,
    countries,
    viewMode,
    showBorders,
    selectedPlace,
    hoveredId,
    publishedIsoSet,
    progressIsoSet,
  ]);

  // Anillos discretos para distinguir lugares con artículos publicados o en investigación
  const researchRings = useMemo(() => {
    const items = articles
      .filter((a) => a.status === 'Publicado' || a.status === 'En investigación')
      .map((a) => ({
        lat: a.lat,
        lng: a.lng,
        status: a.status,
        maxR: a.status === 'Publicado' ? 3.2 : 2.2,
      }));

    if (selectedPlace && !items.some((i) => Math.abs(i.lat - selectedPlace.lat) < 0.5 && Math.abs(i.lng - selectedPlace.lng) < 0.5)) {
      items.push({
        lat: selectedPlace.lat,
        lng: selectedPlace.lng,
        status: 'Publicado',
        maxR: 2.6,
      });
    }
    return items;
  }, [articles, selectedPlace]);

  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe) return;

    globe
      .ringsData(researchRings)
      .ringColor((d: object) => {
        const item = d as { status: string };
        return item.status === 'En investigación'
          ? (t: number) => `rgba(122, 90, 30, ${Math.max(0, 0.65 - t * 0.65)})`
          : (t: number) => `rgba(45, 90, 60, ${Math.max(0, 0.72 - t * 0.72)})`;
      })
      .ringMaxRadius('maxR')
      .ringPropagationSpeed(1.1)
      .ringRepeatPeriod(2400);
  }, [ready, researchRings]);

  // Etiquetas progresivas en español según nivel de zoom y hemisferio visible
  const visibleLabels = useMemo<LabelDatum[]>(() => {
    if (!showLabels) return [];

    const alt = cameraState.altitude;
    const camLat = cameraState.lat;
    const camLng = cameraState.lng;
    const maxAngle = alt > 1.8 ? 72 : alt > 1.0 ? 52 : 34;

    const list: LabelDatum[] = [];

    // 1. Accidentes geográficos curados (continentes, océanos, mares, islas, estrechos, ríos, etc.)
    for (const f of features) {
      const minAlt = f.minAltitude ?? 0;
      if (alt > f.maxAltitude || alt < minAlt) continue;

      const dist = angularDistanceDeg(camLat, camLng, f.lat, f.lng);
      if (dist > maxAngle) continue;

      const place = featureToSelectedPlace(f, articles);
      const kind: LabelDatum['kind'] =
        f.category === 'continentes'
          ? 'continent'
          : f.category === 'oceanos'
            ? 'ocean'
            : f.category === 'mares' || f.category === 'golfos'
              ? 'sea'
              : f.category === 'capitales'
                ? 'capital'
                : 'feature';

      list.push({
        id: f.id,
        name: f.name,
        lat: f.lat,
        lng: f.lng,
        kind,
        status: place.status,
        place,
      });
    }

    // 2. Nombres de países progresivos según zoom y relevancia cartográfica (labelRank)
    if (alt <= 2.15) {
      const maxRank = alt > 1.55 ? 2 : alt > 1.05 ? 3 : alt > 0.72 ? 5 : 9;
      for (const c of countries) {
        const p = c.properties;
        if (p.iso3 === 'ATA') continue;
        const isPublished = publishedIsoSet.has(p.iso3?.toUpperCase());
        const isSelected = selectedPlace?.iso3?.toUpperCase() === p.iso3?.toUpperCase();

        if (!isPublished && !isSelected && p.labelRank > maxRank) continue;

        const dist = angularDistanceDeg(camLat, camLng, p.lat, p.lng);
        if (dist > maxAngle) continue;

        const place = countryToSelectedPlace(p, articles);
        list.push({
          id: `country-${p.id}`,
          name: p.name,
          lat: p.lat,
          lng: p.lng,
          kind: 'country',
          status: place.status,
          place,
        });
      }
    }

    // Evitar saturación visual: priorizar publicados, seleccionados, continentes y océanos
    const priority = (item: LabelDatum) => {
      if (selectedPlace && item.place.slug === selectedPlace.slug) return 100;
      if (item.status === 'Publicado') return 90;
      if (item.status === 'En investigación') return 80;
      if (item.kind === 'continent' || item.kind === 'ocean') return 70;
      if (item.kind === 'country') return 60;
      if (item.kind === 'sea') return 50;
      return 40;
    };

    const sorted = list.sort((a, b) => priority(b) - priority(a));
    const minSeparationDeg = alt > 1.8 ? 14 : alt > 1.1 ? 7.5 : alt > 0.7 ? 3.5 : 1.6;
    const accepted: LabelDatum[] = [];

    for (const candidate of sorted) {
      if (accepted.length >= 46) break;
      const tooClose = accepted.some(
        (existing) =>
          angularDistanceDeg(existing.lat, existing.lng, candidate.lat, candidate.lng) <
          minSeparationDeg,
      );
      if (!tooClose || priority(candidate) >= 90) {
        accepted.push(candidate);
      }
    }

    return accepted;
  }, [showLabels, cameraState, features, countries, articles, publishedIsoSet, selectedPlace]);

  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe) return;

    globe.htmlElementsData(visibleLabels).htmlElement((d: object) => {
      const item = d as LabelDatum;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.pointerEvents = 'auto';
      btn.style.cursor = 'pointer';
      btn.style.background = 'transparent';
      btn.style.border = 'none';
      btn.style.padding = '1px 4px';
      btn.style.whiteSpace = 'nowrap';
      btn.style.userSelect = 'none';
      btn.style.transform = 'translate(-50%, -50%)';
      btn.style.transition = 'opacity 0.2s ease';

      const isPhysical = viewMode === 'physical';
      const halo = isPhysical
        ? '0 1px 3px rgba(10,16,24,0.9), 0 0 2px rgba(10,16,24,0.85)'
        : '0 0 4px rgba(255,255,255,0.95), 0 0 2px rgba(255,255,255,0.95)';

      btn.style.textShadow = halo;

      if (item.kind === 'continent') {
        btn.style.fontFamily = '"Lora", Georgia, serif';
        btn.style.fontSize = '11px';
        btn.style.fontWeight = '600';
        btn.style.letterSpacing = '0.18em';
        btn.style.textTransform = 'uppercase';
        btn.style.color = isPhysical ? 'rgba(255,255,255,0.92)' : '#4c4840';
        btn.textContent = item.name;
      } else if (item.kind === 'ocean' || item.kind === 'sea') {
        btn.style.fontFamily = '"Lora", Georgia, serif';
        btn.style.fontStyle = 'italic';
        btn.style.fontSize = item.kind === 'ocean' ? '11.5px' : '10.5px';
        btn.style.letterSpacing = item.kind === 'ocean' ? '0.08em' : '0.03em';
        btn.style.color = isPhysical ? 'rgba(219, 236, 250, 0.92)' : '#44637f';
        btn.textContent = item.name;
      } else if (item.kind === 'capital') {
        btn.style.fontFamily = '"Inter", sans-serif';
        btn.style.fontSize = '10px';
        btn.style.fontWeight = '500';
        btn.style.color = isPhysical ? '#ffffff' : '#1d3b58';
        btn.textContent = `• ${item.name}`;
      } else if (item.kind === 'country') {
        btn.style.fontFamily = '"Inter", sans-serif';
        btn.style.fontSize = '10.5px';
        btn.style.fontWeight = item.status === 'Publicado' ? '600' : '500';
        btn.style.color =
          item.status === 'Publicado'
            ? isPhysical
              ? '#d4f3da'
              : '#1f492e'
            : isPhysical
              ? '#f7f7f5'
              : '#24221f';
        btn.textContent = item.status === 'Publicado' ? `● ${item.name}` : item.name;
      } else {
        btn.style.fontFamily = '"Lora", Georgia, serif';
        btn.style.fontSize = '10px';
        btn.style.color = isPhysical ? 'rgba(244, 240, 228, 0.92)' : '#5a5347';
        btn.textContent = item.name;
      }

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectRef.current(item.place);
      });

      return btn;
    });
  }, [ready, visibleLabels, viewMode]);

  return (
    <div className="w-full h-full relative bg-white overflow-hidden">
      <div
        ref={containerRef}
        className="w-full h-full"
        aria-label="Globo terráqueo interactivo en tres dimensiones"
      />
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/90 pointer-events-none">
          <div className="text-center">
            <div className="w-8 h-8 mx-auto rounded-full border-2 border-rule-strong border-t-accent animate-spin" />
            <p className="font-serif text-sm text-ink-muted mt-3">
              Preparando globo terráqueo...
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
