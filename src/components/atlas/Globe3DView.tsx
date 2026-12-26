import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ArticleSummary,
  ConnectionArc,
  CountryGeoFeature,
  GeographicFeature,
  HydrologyDataset,
  MeasurePoint,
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
  showHydrology: boolean;
  hydrology: HydrologyDataset | null;
  arcs: ConnectionArc[];
  activeTheme: string;
  measurePoints: MeasurePoint[];
  selectedPlace: SelectedPlace | null;
  baseUrl: string;
  onSelectPlace: (place: SelectedPlace) => void;
  onCameraChange: (altitude: number) => void;
  onWebGLError: () => void;
  controllerRef: React.RefObject<GlobeController | null>;
}

const INITIAL_POV = { lat: 20, lng: -20, altitude: 2.35 };

function getZoomBand(alt: number): number {
  if (alt > 2.0) return 0;
  if (alt > 1.35) return 1;
  if (alt > 0.85) return 2;
  return 3;
}

export const Globe3DView: React.FC<Globe3DViewProps> = ({
  countries,
  features,
  articles,
  viewMode,
  showBorders,
  showLabels,
  showHydrology,
  hydrology,
  arcs,
  activeTheme,
  measurePoints,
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

  // Tooltip ligero en hover: CERO reconstrucción de polígonos WebGL al mover el ratón
  const [hoverPill, setHoverPill] = useState<{
    name: string;
    iso2?: string;
    isPublished: boolean;
  } | null>(null);

  const [cameraState, setCameraState] = useState({
    lat: INITIAL_POV.lat,
    lng: INITIAL_POV.lng,
    altitude: INITIAL_POV.altitude,
    band: getZoomBand(INITIAL_POV.altitude),
  });

  const prefersReducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    [],
  );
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

  const publishedIsoSetRef = useRef(publishedIsoSet);
  publishedIsoSetRef.current = publishedIsoSet;

  const progressIsoSet = useMemo(
    () =>
      new Set(
        articles
          .filter((a) => a.status === 'En investigación' && a.iso3)
          .map((a) => a.iso3!.toUpperCase()),
      ),
    [articles],
  );

  // Inicialización optimizada y diferida de Globe.gl
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    let debounceTimer: number | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let boundControls: any = null;
    let boundControlsHandler: (() => void) | null = null;

    // Pausar el bucle WebGL cuando la pestaña está oculta (registrado síncronamente para limpieza segura)
    const onVisibility = () => {
      if (!globeRef.current) return;
      if (document.hidden) {
        globeRef.current.pauseAnimation?.();
      } else {
        globeRef.current.resumeAnimation?.();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    async function init() {
      try {
        const [{ default: Globe }] = await Promise.all([import('globe.gl')]);
        if (cancelled || !container) return;

        politicalTexRef.current = createPoliticalOceanTexture();

        const globe = new Globe(container, {
          rendererConfig: {
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
            stencil: false,
          },
          waitForGlobeReady: false,
        });

        globe
          .backgroundColor('#ffffff')
          .globeImageUrl(politicalTexRef.current)
          .showAtmosphere(true)
          .atmosphereColor('#96afc7')
          .atmosphereAltitude(0.09)
          .polygonAltitude(0.004)
          .polygonCapCurvatureResolution(6)
          .polygonsTransitionDuration(0)
          .polygonSideColor(() => 'rgba(0, 0, 0, 0)')
          .htmlTransitionDuration(0);

        const renderer = globe.renderer();
        // Tope 1.5x para reducir carga de fragmentos GPU ~44 % en pantallas HiDPI manteniendo nitidez
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

        const scene = globe.scene();
        scene.children.forEach((child) => {
          if (child.type === 'AmbientLight') {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (child as any).intensity = 1.75;
          }
          if (child.type === 'DirectionalLight') {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (child as any).intensity = 0.55;
          }
        });

        const controls = globe.controls();
        controls.enableDamping = true;
        controls.dampingFactor = 0.1;
        controls.rotateSpeed = 0.72;
        controls.zoomSpeed = 0.95;
        controls.minDistance = 118;
        controls.maxDistance = 480;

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

        // Debounce inteligente en cambios de cámara: solo actualiza etiquetas si cambia banda o gira > 16°
        const handleControlsChange = () => {
          if (debounceTimer !== null) window.clearTimeout(debounceTimer);
          debounceTimer = window.setTimeout(() => {
            debounceTimer = null;
            if (!globeRef.current) return;
            const pov = globeRef.current.pointOfView();
            const alt = Number((pov.altitude ?? INITIAL_POV.altitude).toFixed(2));
            const lat = Math.round(pov.lat ?? 0);
            const lng = Math.round(pov.lng ?? 0);
            const band = getZoomBand(alt);

            onCameraChangeRef.current(alt);
            setCameraState((prev) => {
              const moved = angularDistanceDeg(prev.lat, prev.lng, lat, lng);
              if (prev.band === band && moved < 16) return prev;
              return { lat, lng, altitude: alt, band };
            });
          }, 240);
        };

        boundControls = controls;
        boundControlsHandler = handleControlsChange;
        controls.addEventListener('change', handleControlsChange);

        // Hover ultra-ligero sin tocar geometrías WebGL
        globe
          .onPolygonHover((poly: object | null) => {
            const f = poly as CountryGeoFeature | null;
            container.style.cursor = f ? 'pointer' : 'grab';
            if (!f?.properties) {
              setHoverPill((prev) => (prev ? null : prev));
              return;
            }
            const iso3 = f.properties.iso3?.toUpperCase() || '';
            setHoverPill((prev) =>
              prev?.name === f.properties.name
                ? prev
                : {
                    name: f.properties.name,
                    iso2: f.properties.iso2 || undefined,
                    isPublished: publishedIsoSetRef.current.has(iso3),
                  },
            );
          })
          .onPolygonClick((poly: object) => {
            const f = poly as CountryGeoFeature;
            if (!f?.properties) return;
            const place = countryToSelectedPlace(f.properties, articlesRef.current);
            onSelectRef.current(place);
          });

        globeRef.current = globe;

        const animMs = prefersReducedMotion ? 0 : 380;
        const focusMs = prefersReducedMotion ? 0 : 780;

        controllerRef.current = {
          zoomIn: () => {
            const pov = globe.pointOfView();
            const nextAlt = Math.max(0.18, (pov.altitude ?? 2) * 0.7);
            globe.pointOfView({ ...pov, altitude: nextAlt }, animMs);
          },
          zoomOut: () => {
            const pov = globe.pointOfView();
            const nextAlt = Math.min(3.4, (pov.altitude ?? 2) * 1.4);
            globe.pointOfView({ ...pov, altitude: nextAlt }, animMs);
          },
          resetView: () => {
            globe.pointOfView(INITIAL_POV, prefersReducedMotion ? 0 : 720);
          },
          focusPlace: (place: SelectedPlace) => {
            globe.pointOfView(
              {
                lat: place.lat,
                lng: place.lng,
                altitude: getFocusAltitude(place),
              },
              focusMs,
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
      document.removeEventListener('visibilitychange', onVisibility);
      if (boundControls && boundControlsHandler) {
        boundControls.removeEventListener('change', boundControlsHandler);
      }
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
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
  }, [baseUrl, controllerRef, onWebGLError, prefersReducedMotion]);

  // Centrar cámara cuando cambia el lugar seleccionado (respetando prefers-reduced-motion)
  useEffect(() => {
    if (!ready || !selectedPlace || !globeRef.current) return;
    globeRef.current.pointOfView(
      {
        lat: selectedPlace.lat,
        lng: selectedPlace.lng,
        altitude: getFocusAltitude(selectedPlace),
      },
      prefersReducedMotion ? 0 : 780,
    );
  }, [ready, selectedPlace, prefersReducedMotion]);

  // Alternar textura política / física bajo demanda
  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe) return;

    if (viewMode === 'physical') {
      globe
        .globeImageUrl(withBase('/textures/earth-physical.webp', baseUrl))
        .bumpImageUrl(withBase('/textures/earth-topology.webp', baseUrl));
    } else {
      globe.globeImageUrl(politicalTexRef.current).bumpImageUrl(null);
    }
  }, [ready, viewMode, baseUrl]);

  // 1) Subir geometría de polígonos SOLO cuando cambia el conjunto (110m <-> 50m)
  const validCountries = useMemo(
    () =>
      countries.filter(
        (f) => f && f.geometry && Array.isArray(f.geometry.coordinates) && f.geometry.coordinates.length > 0,
      ),
    [countries],
  );

  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe || validCountries.length === 0) return;

    globe
      .polygonGeoJsonGeometry((d: object) => (d as CountryGeoFeature).geometry)
      .polygonsData(validCountries);
  }, [ready, validCountries]);

  const themeIsoSet = useMemo(() => {
    if (!activeTheme) return null;
    return new Set(
      articles
        .filter((a) => a.iso3 && a.historicalThemes.includes(activeTheme))
        .map((a) => a.iso3!.toUpperCase()),
    );
  }, [articles, activeTheme]);

  // 2) Actualizar SOLO colores y bordes (sin tocar polygonAltitude para no re-triangular mallas WebGL)
  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe || validCountries.length === 0) return;

    const selectedIso3 = selectedPlace?.iso3?.toUpperCase() || null;

    globe
      .polygonCapColor((d: object) => {
        const f = d as CountryGeoFeature;
        const iso3 = f.properties.iso3?.toUpperCase();
        const isSelected = Boolean(selectedIso3 && iso3 === selectedIso3);
        const isThemeMatch = Boolean(themeIsoSet && iso3 && themeIsoSet.has(iso3));
        const isPublished = Boolean(iso3 && publishedIsoSet.has(iso3));
        const isProgress = Boolean(iso3 && progressIsoSet.has(iso3));

        if (viewMode === 'physical') {
          if (isSelected) return 'rgba(29, 59, 88, 0.56)';
          if (isThemeMatch) return 'rgba(29, 59, 88, 0.48)';
          if (!themeIsoSet && isPublished) return 'rgba(45, 90, 60, 0.42)';
          if (!themeIsoSet && isProgress) return 'rgba(138, 101, 35, 0.34)';
          return 'rgba(255, 255, 255, 0.01)';
        }

        if (isSelected) return '#274d70';
        if (isThemeMatch) return '#8eb8d9';
        if (!themeIsoSet && isPublished) return '#c2dcc5';
        if (!themeIsoSet && isProgress) return '#efe3c4';
        return getPoliticalCountryFill(iso3 || f.properties.id);
      })
      .polygonStrokeColor((d: object) => {
        const f = d as CountryGeoFeature;
        const iso3 = f.properties.iso3?.toUpperCase();
        if (selectedIso3 && iso3 === selectedIso3) {
          return viewMode === 'physical' ? '#ffffff' : '#13283c';
        }
        if (themeIsoSet && iso3 && themeIsoSet.has(iso3)) {
          return viewMode === 'physical' ? '#e3f1fc' : '#1d3b58';
        }
        if (!themeIsoSet && iso3 && publishedIsoSet.has(iso3)) {
          return viewMode === 'physical' ? '#d8f0dc' : '#2d5a3c';
        }
        if (!showBorders) return 'rgba(0, 0, 0, 0)';
        return viewMode === 'physical' ? 'rgba(255, 255, 255, 0.45)' : '#948f83';
      });
  }, [
    ready,
    validCountries,
    viewMode,
    showBorders,
    selectedPlace,
    publishedIsoSet,
    progressIsoSet,
    themeIsoSet,
  ]);

  // Capa opcional de hidrografía (ríos y contornos de lagos de Natural Earth)
  const hydroPaths = useMemo(() => {
    if (!showHydrology || !hydrology) return [];
    const lines: number[][][] = [];
    for (const r of hydrology.rivers) {
      if (r.geometry.type === 'LineString') {
        lines.push(r.geometry.coordinates as number[][]);
      } else if (r.geometry.type === 'MultiLineString') {
        for (const seg of r.geometry.coordinates as number[][][]) lines.push(seg);
      }
    }
    for (const l of hydrology.lakes) {
      if (l.geometry.type === 'Polygon') {
        const poly = l.geometry.coordinates as number[][][];
        if (poly[0]) lines.push(poly[0]);
      } else if (l.geometry.type === 'MultiPolygon') {
        for (const poly of l.geometry.coordinates as number[][][][]) {
          if (poly[0]) lines.push(poly[0]);
        }
      }
    }
    return lines;
  }, [showHydrology, hydrology]);

  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe) return;

    globe
      .pathsData(hydroPaths)
      .pathPoints((d: object) => d as number[][])
      .pathPointLat((p: number[]) => p[1])
      .pathPointLng((p: number[]) => p[0])
      .pathPointAlt(0.0055)
      .pathStroke(0.5)
      .pathColor(() =>
        viewMode === 'physical' ? 'rgba(147, 205, 250, 0.78)' : 'rgba(62, 121, 170, 0.72)',
      )
      .pathTransitionDuration(0);
  }, [ready, hydroPaths, viewMode]);

  // Arcos de conexiones históricas (relatedPlaces) y medición de distancia ortodrómica
  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe) return;

    globe
      .arcsData(arcs)
      .arcStartLat((d: object) => (d as ConnectionArc).startLat)
      .arcStartLng((d: object) => (d as ConnectionArc).startLng)
      .arcEndLat((d: object) => (d as ConnectionArc).endLat)
      .arcEndLng((d: object) => (d as ConnectionArc).endLng)
      .arcColor((d: object) => {
        const arc = d as ConnectionArc;
        if (arc.kind === 'measure') {
          return viewMode === 'physical' ? ['#fbbf24', '#f59e0b'] : ['#b45309', '#d97706'];
        }
        return viewMode === 'physical'
          ? ['rgba(167, 243, 208, 0.9)', 'rgba(147, 197, 253, 0.9)']
          : ['rgba(31, 107, 67, 0.85)', 'rgba(29, 59, 88, 0.85)'];
      })
      .arcStroke((d: object) => ((d as ConnectionArc).kind === 'measure' ? 0.75 : 0.45))
      .arcDashLength((d: object) => ((d as ConnectionArc).kind === 'measure' ? 0.35 : 0.6))
      .arcDashGap((d: object) => ((d as ConnectionArc).kind === 'measure' ? 0.12 : 0.25))
      .arcDashAnimateTime(prefersReducedMotion ? 0 : 2800)
      .arcsTransitionDuration(0);
  }, [ready, arcs, viewMode, prefersReducedMotion]);

  // Marcadores 3D visibles para los puntos A y B de la regla ortodrómica
  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe) return;

    globe
      .pointsData(measurePoints)
      .pointLat((d: object) => (d as MeasurePoint).lat)
      .pointLng((d: object) => (d as MeasurePoint).lng)
      .pointColor(() => (viewMode === 'physical' ? '#fbbf24' : '#b45309'))
      .pointRadius(0.55)
      .pointAltitude(0.035)
      .pointsTransitionDuration(0);
  }, [ready, measurePoints, viewMode]);

  // Anillos mínimos para artículos publicados / en investigación (filtrados por tema si hay uno activo)
  const researchRings = useMemo(() => {
    return articles
      .filter((a) => {
        if (activeTheme) return a.historicalThemes.includes(activeTheme);
        return a.status === 'Publicado' || a.status === 'En investigación';
      })
      .map((a) => ({
        lat: a.lat,
        lng: a.lng,
        status: activeTheme ? 'Tema' : a.status,
        maxR: a.status === 'Publicado' ? 3.0 : 2.2,
      }));
  }, [articles, activeTheme]);

  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe) return;

    globe
      .ringsData(researchRings)
      .ringColor((d: object) => {
        const item = d as { status: string };
        if (item.status === 'Tema') {
          return (t: number) => `rgba(29, 59, 88, ${Math.max(0, 0.8 - t * 0.8)})`;
        }
        return item.status === 'En investigación'
          ? (t: number) => `rgba(122, 90, 30, ${Math.max(0, 0.55 - t * 0.55)})`
          : (t: number) => `rgba(45, 90, 60, ${Math.max(0, 0.7 - t * 0.7)})`;
      })
      .ringMaxRadius('maxR')
      .ringPropagationSpeed(prefersReducedMotion ? 0 : 0.9)
      .ringRepeatPeriod(2800);
  }, [ready, researchRings, prefersReducedMotion]);

  // Etiquetas progresivas acotadas (máx 30 visibles) para 60fps estables
  const visibleLabels = useMemo<LabelDatum[]>(() => {
    if (!showLabels) return [];

    const alt = cameraState.altitude;
    const camLat = cameraState.lat;
    const camLng = cameraState.lng;
    const maxAngle = alt > 1.8 ? 66 : alt > 1.0 ? 48 : 30;

    const list: LabelDatum[] = [];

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

    if (alt <= 2.05) {
      const maxRank = alt > 1.5 ? 2 : alt > 1.0 ? 3 : alt > 0.68 ? 5 : 9;
      for (const c of validCountries) {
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
    const minSeparationDeg = alt > 1.8 ? 15 : alt > 1.1 ? 8 : alt > 0.7 ? 3.8 : 1.7;
    const accepted: LabelDatum[] = [];

    for (const candidate of sorted) {
      if (accepted.length >= 30) break;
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
  }, [showLabels, cameraState, features, validCountries, articles, publishedIsoSet, selectedPlace]);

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

      const isPhysical = viewMode === 'physical';
      btn.style.textShadow = isPhysical
        ? '0 1px 3px rgba(10,16,24,0.9), 0 0 2px rgba(10,16,24,0.85)'
        : '0 0 4px rgba(255,255,255,0.95), 0 0 2px rgba(255,255,255,0.95)';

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
    <div style={{ touchAction: 'none' }} className="w-full h-full relative bg-white overflow-hidden touch-none">
      <div
        ref={containerRef}
        className="w-full h-full"
        aria-label="Globo terráqueo interactivo en tres dimensiones"
      />

      {/* Indicador ultraligero en hover sin coste WebGL (solo escritorio) */}
      {hoverPill && (
        <div className="pointer-events-none hidden sm:inline-flex fixed bottom-6 left-1/2 -translate-x-1/2 z-20 items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/92 backdrop-blur-md shadow-md text-xs text-ink">
          {hoverPill.iso2 && (
            <img
              src={withBase(`/flags/${hoverPill.iso2.toLowerCase()}.svg`, baseUrl)}
              alt=""
              width={18}
              height={13}
              className="orbis-flag h-3.5 w-auto"
            />
          )}
          <span className="font-medium">{hoverPill.name}</span>
          {hoverPill.isPublished && (
            <span className="w-2 h-2 rounded-full bg-published inline-block" title="Artículo publicado" />
          )}
        </div>
      )}

      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/90 pointer-events-none">
          <div className="text-center">
            <div className="w-7 h-7 mx-auto rounded-full border-2 border-paper-warm border-t-accent animate-spin" />
            <p className="font-serif text-sm text-ink-muted mt-3">
              Preparando globo terráqueo...
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
