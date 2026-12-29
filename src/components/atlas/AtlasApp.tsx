import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  Compass,
  GitBranch,
  Globe2,
  Layers,
  Map as MapIcon,
  Minus,
  Plus,
  RotateCcw,
  Ruler,
  Scale,
  Tag,
  Waves,
  X,
} from 'lucide-react';
import type {
  ArticleSummary,
  ConnectionArc,
  CountryGeoCollection,
  CountryGeoFeature,
  HydrologyDataset,
  MeasurePoint,
  SelectedPlace,
} from '@/types/atlas';
import { GEOGRAPHIC_FEATURES } from '@/data/geographic-features';
import { HISTORICAL_ROUTES } from '@/data/historical-routes';
import {
  countryToSelectedPlace,
  featureToSelectedPlace,
  haversineKm,
  normalizeQuery,
} from '@/lib/atlas-utils';
import { isWebGLAvailable } from '@/lib/webgl';
import { withBase } from '@/lib/paths';
import type { GlobeController } from './Globe3DView';
import { Map2DFallback } from './Map2DFallback';
import { SearchBar } from './SearchBar';
import { PlacePanel } from './PlacePanel';

const loadGlobe3DModule = () => import('./Globe3DView');
const LazyGlobe3DView = lazy(() =>
  loadGlobe3DModule().then((m) => ({ default: m.Globe3DView })),
);

const RENDER_MODE_STORAGE_KEY = 'orbis:render-mode';

interface AtlasAppProps {
  articles: ArticleSummary[];
  baseUrl: string;
}

interface GlobeErrorBoundaryProps {
  onError: () => void;
  children: React.ReactNode;
}

class GlobeErrorBoundary extends React.Component<
  GlobeErrorBoundaryProps,
  { hasError: boolean }
> {
  constructor(props: GlobeErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('Error en el motor 3D, activando vista 2D alternativa:', error);
    this.props.onError();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export const AtlasApp: React.FC<AtlasAppProps> = ({ articles, baseUrl }) => {
  // Arranque instantáneo en 2D: el motor 3D (Three.js) es elegible bajo demanda
  const [renderMode, setRenderMode] = useState<'3d' | '2d'>('2d');
  const [webglUnsupported, setWebglUnsupported] = useState(false);
  const [viewMode, setViewMode] = useState<'political' | 'physical'>('political');
  const [showBorders, setShowBorders] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showHydrology, setShowHydrology] = useState(false);
  const [hydrology, setHydrology] = useState<HydrologyDataset | null>(null);
  const [showHistoricalRoutes, setShowHistoricalRoutes] = useState(false);
  const [showConnections, setShowConnections] = useState(false);
  const [activeTheme, setActiveTheme] = useState('');
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<MeasurePoint[]>([]);

  const [countries, setCountries] = useState<CountryGeoFeature[]>([]);
  const [countriesLoaded, setCountriesLoaded] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(null);
  const [urlInitialized, setUrlInitialized] = useState(false);

  const controllerRef = useRef<GlobeController | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pendingLugarRef = useRef<string | null>(null);
  const hydroRequestedRef = useRef(false);
  const preloaded3DRef = useRef(false);

  const preload3D = useCallback(() => {
    if (preloaded3DRef.current || webglUnsupported) return;
    preloaded3DRef.current = true;
    loadGlobe3DModule().catch(() => {
      preloaded3DRef.current = false;
    });
  }, [webglUnsupported]);

  const switchRenderMode = useCallback((mode: '2d' | '3d') => {
    setRenderMode(mode);
    try {
      window.localStorage.setItem(RENDER_MODE_STORAGE_KEY, mode);
    } catch {
      // Modo privado o sin almacenamiento
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const modo = params.get('modo');
    const vista = params.get('vista');
    const tema = params.get('tema');
    const lugar = params.get('lugar');
    if (lugar) pendingLugarRef.current = lugar;
    if (vista === 'fisica') setViewMode('physical');
    else if (vista === 'politica') setViewMode('political');
    if (tema) setActiveTheme(tema);

    const webglOk = isWebGLAvailable();
    if (!webglOk) {
      setWebglUnsupported(true);
      setRenderMode('2d');
    } else if (modo === '3d') {
      setRenderMode('3d');
    } else if (modo === '2d') {
      setRenderMode('2d');
    } else {
      try {
        const saved = window.localStorage.getItem(RENDER_MODE_STORAGE_KEY);
        if (saved === '3d' && window.innerWidth >= 768) {
          setRenderMode('3d');
        }
      } catch {
        // Mantener 2D instantáneo por defecto
      }
    }
    setUrlInitialized(true);
  }, []);

  // Carga diferida de ríos y lagos (136 KB) solo al activar la capa de Hidrografía
  useEffect(() => {
    if (!showHydrology || hydrology || hydroRequestedRef.current) return;
    hydroRequestedRef.current = true;
    fetch(withBase('/data/hydrology-atlas.geojson', baseUrl))
      .then((r) => r.json() as Promise<HydrologyDataset>)
      .then((data) => setHydrology(data))
      .catch(() => {
        hydroRequestedRef.current = false;
      });
  }, [showHydrology, hydrology, baseUrl]);

  // Carga única de la capa optimizada (242 entidades y todas las islas de Natural Earth 50m, 402 KB)
  useEffect(() => {
    let active = true;

    fetch(withBase('/data/countries-atlas.geojson', baseUrl))
      .then((r) => r.json() as Promise<CountryGeoCollection>)
      .then((geo) => {
        if (!active) return;
        setCountries(geo.features);
      })
      .catch((err) => {
        console.error('Error al cargar los datos geográficos iniciales:', err);
      })
      .finally(() => {
        if (active) setCountriesLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [baseUrl]);

  const handle3DCameraChange = useCallback((_altitude: number) => {
    // Capa única simplificada con todas las islas: evita congelaciones al hacer zoom
  }, []);

  // Catálogo unificado de búsqueda (los 241 territorios + accidentes geográficos)
  const searchablePlaces = useMemo<SelectedPlace[]>(() => {
    const map = new Map<string, SelectedPlace>();
    const sourceCountries = countries.map((f) => f.properties).filter((p) => p.iso3 !== 'ATA');

    for (const c of sourceCountries) {
      const place = countryToSelectedPlace(c, articles);
      const key = `${place.category}:${place.slug}`;
      const existing = map.get(key);
      if (!existing || (place.pop ?? 0) > (existing.pop ?? 0)) {
        map.set(key, place);
      }
    }

    for (const f of GEOGRAPHIC_FEATURES) {
      const place = featureToSelectedPlace(f, articles);
      const key = `${place.category}:${place.slug}`;
      if (!map.has(key)) {
        map.set(key, place);
      }
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [countries, articles]);

  // Selección automática si llega ?lugar=<slug> (espera a que cargue countries-atlas.geojson antes de descartar)
  useEffect(() => {
    const lugar = pendingLugarRef.current;
    if (!lugar || searchablePlaces.length === 0) return;

    const targetNorm = normalizeQuery(lugar);
    const found = searchablePlaces.find(
      (p) =>
        normalizeQuery(`${p.category}:${p.slug}`) === targetNorm ||
        normalizeQuery(p.slug) === targetNorm ||
        normalizeQuery(p.name) === targetNorm,
    );

    if (found) {
      pendingLugarRef.current = null;
      setSelectedPlace(found);
    } else if (countriesLoaded) {
      pendingLugarRef.current = null;
    }
  }, [searchablePlaces, countriesLoaded]);

  // Sincronizar lugar, modo y vista en la URL para enlaces compartibles e historial limpio
  useEffect(() => {
    if (!urlInitialized) return;
    const params = new URLSearchParams(window.location.search);
    if (selectedPlace) {
      params.set('lugar', selectedPlace.slug);
    } else if (!pendingLugarRef.current) {
      params.delete('lugar');
    }

    if (renderMode === '3d' && !webglUnsupported) params.set('modo', '3d');
    else params.delete('modo');

    if (viewMode === 'physical') params.set('vista', 'fisica');
    else params.delete('vista');

    if (activeTheme) params.set('tema', activeTheme);
    else params.delete('tema');

    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
    window.history.replaceState(null, '', nextUrl);
  }, [urlInitialized, selectedPlace, renderMode, viewMode, activeTheme, webglUnsupported, countriesLoaded]);

  // Atajos de teclado globales (Esc, /, Ctrl+K, +, -, 0)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (e.key === 'Escape') {
        if (measureMode) {
          setMeasureMode(false);
          setMeasurePoints([]);
        } else {
          setSelectedPlace(null);
        }
        return;
      }

      if (inInput) return;

      if (e.key === '/') {
        e.preventDefault();
        e.stopPropagation();
        window.requestAnimationFrame(() => {
          searchInputRef.current?.focus();
        });
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        controllerRef.current?.zoomIn();
      } else if (e.key === '-') {
        e.preventDefault();
        controllerRef.current?.zoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        setSelectedPlace(null);
        controllerRef.current?.resetView();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [measureMode]);

  const handleSelectPlace = useCallback(
    (place: SelectedPlace) => {
      if (measureMode) {
        setMeasurePoints((prev) => {
          const nextPt: MeasurePoint = { name: place.name, lat: place.lat, lng: place.lng };
          if (prev.length >= 2) return [nextPt];
          return [...prev, nextPt];
        });
        return;
      }
      pendingLugarRef.current = null;
      setSelectedPlace((prev) => {
        if (prev && prev.id === place.id && prev.category === place.category) {
          controllerRef.current?.focusPlace(place);
          return prev;
        }
        return place;
      });
    },
    [measureMode],
  );

  const availableThemes = useMemo(() => {
    const set = new Set<string>();
    for (const a of articles) {
      for (const t of a.historicalThemes) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [articles]);

  // Arcos de conexiones históricas (relatedPlaces) + arco de regla de distancia
  const arcs = useMemo<ConnectionArc[]>(() => {
    const list: ConnectionArc[] = [];

    if (showConnections) {
      const placeIndex = new Map<string, { lat: number; lng: number; name: string }>();
      for (const p of searchablePlaces) {
        placeIndex.set(`${p.category}:${p.slug}`, { lat: p.lat, lng: p.lng, name: p.name });
        if (!placeIndex.has(p.slug)) {
          placeIndex.set(p.slug, { lat: p.lat, lng: p.lng, name: p.name });
        }
      }

      const sourceArticles = selectedPlace
        ? articles.filter(
            (a) =>
              (a.slug === selectedPlace.slug && a.category === selectedPlace.category) ||
              (selectedPlace.iso3 && a.iso3?.toUpperCase() === selectedPlace.iso3.toUpperCase()),
          )
        : activeTheme
          ? articles.filter((a) => a.historicalThemes.includes(activeTheme))
          : articles.filter((a) => a.status === 'Publicado');

      for (const art of sourceArticles) {
        for (const rel of art.relatedPlaces ?? []) {
          const target =
            placeIndex.get(`${rel.category}:${rel.slug}`) ?? placeIndex.get(rel.slug);
          if (!target) continue;
          list.push({
            id: `rel-${art.slug}-${rel.slug}`,
            startLat: art.lat,
            startLng: art.lng,
            endLat: target.lat,
            endLng: target.lng,
            label: `${art.title} ↔ ${rel.name}`,
            kind: 'related',
          });
        }
      }
    }

    if (measurePoints.length === 2) {
      list.push({
        id: 'measure-arc',
        startLat: measurePoints[0].lat,
        startLng: measurePoints[0].lng,
        endLat: measurePoints[1].lat,
        endLng: measurePoints[1].lng,
        label: `${measurePoints[0].name} ↔ ${measurePoints[1].name}`,
        kind: 'measure',
      });
    }

    return list;
  }, [showConnections, selectedPlace, articles, searchablePlaces, measurePoints]);

  const measuredDistance = useMemo(() => {
    if (measurePoints.length !== 2) return null;
    const km = haversineKm(
      measurePoints[0].lat,
      measurePoints[0].lng,
      measurePoints[1].lat,
      measurePoints[1].lng,
    );
    return {
      km: Math.round(km),
      nm: Math.round(km / 1.852),
    };
  }, [measurePoints]);

  const handleWebGLError = useCallback(() => {
    setWebglUnsupported(true);
    setRenderMode('2d');
  }, []);

  const publishedCount = useMemo(
    () => articles.filter((a) => a.status === 'Publicado').length,
    [articles],
  );
  const inProgressCount = useMemo(
    () => articles.filter((a) => a.status === 'En investigación').length,
    [articles],
  );

  return (
    <div className="relative w-full h-full bg-white overflow-hidden">
      {renderMode === '3d' ? (
        <GlobeErrorBoundary onError={handleWebGLError}>
          <Suspense
            fallback={
              <div className="w-full h-full flex items-center justify-center bg-white">
                <div className="text-center">
                  <div className="w-7 h-7 mx-auto rounded-full border-2 border-paper-warm border-t-accent animate-spin" />
                  <p className="font-serif text-sm text-ink-muted mt-3">
                    Cargando globo 3D…
                  </p>
                </div>
              </div>
            }
          >
            <LazyGlobe3DView
              countries={countries}
              features={GEOGRAPHIC_FEATURES}
              articles={articles}
              viewMode={viewMode}
              showBorders={showBorders}
              showLabels={showLabels}
              showHydrology={showHydrology}
              hydrology={hydrology}
              showHistoricalRoutes={showHistoricalRoutes}
              historicalRoutes={HISTORICAL_ROUTES}
              arcs={arcs}
              activeTheme={activeTheme}
              measurePoints={measurePoints}
              selectedPlace={selectedPlace}
              baseUrl={baseUrl}
              onSelectPlace={handleSelectPlace}
              onCameraChange={handle3DCameraChange}
              onWebGLError={handleWebGLError}
              controllerRef={controllerRef}
            />
          </Suspense>
        </GlobeErrorBoundary>
      ) : (
        <Map2DFallback
          countries={countries}
          features={GEOGRAPHIC_FEATURES}
          articles={articles}
          viewMode={viewMode}
          showBorders={showBorders}
          showLabels={showLabels}
          showHydrology={showHydrology}
          hydrology={hydrology}
          showHistoricalRoutes={showHistoricalRoutes}
          historicalRoutes={HISTORICAL_ROUTES}
          arcs={arcs}
          activeTheme={activeTheme}
          measurePoints={measurePoints}
          selectedPlace={selectedPlace}
          baseUrl={baseUrl}
          onSelectPlace={handleSelectPlace}
          controllerRef={controllerRef}
        />
      )}

      {/* Controles flotantes minimalistas sin navbar */}
      <div className="absolute top-4 left-4 right-4 md:right-auto z-20 flex flex-col gap-2.5 pointer-events-none">
        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          <span className="font-serif text-xl font-semibold tracking-tight text-ink select-none bg-white/88 backdrop-blur-md px-3.5 py-1.5 rounded-full shadow-xs">
            Orbis
          </span>
          <a
            href={withBase('/biblioteca/', baseUrl)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/88 backdrop-blur-md shadow-xs text-xs font-medium text-ink-muted hover:text-accent transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Biblioteca</span>
          </a>
          <a
            href={withBase('/cronologia/', baseUrl)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/88 backdrop-blur-md shadow-xs text-xs font-medium text-ink-muted hover:text-accent transition-colors"
          >
            <Clock className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Cronología</span>
          </a>
          <a
            href={withBase('/comparar/', baseUrl)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/88 backdrop-blur-md shadow-xs text-xs font-medium text-ink-muted hover:text-accent transition-colors"
          >
            <Scale className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Comparar</span>
          </a>
        </div>

        <div className="pointer-events-auto">
          <SearchBar
            places={searchablePlaces}
            baseUrl={baseUrl}
            onSelect={handleSelectPlace}
            inputRef={searchInputRef}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <div
            role="group"
            aria-label="Tipo de mapa"
            className="inline-flex rounded-full bg-white/90 backdrop-blur-md p-0.5 shadow-sm text-xs"
          >
            <button
              type="button"
              onClick={() => setViewMode('political')}
              className={`px-3 py-1 rounded-full transition-colors ${
                viewMode === 'political'
                  ? 'bg-accent text-white font-medium'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Política
            </button>
            <button
              type="button"
              onClick={() => setViewMode('physical')}
              className={`px-3 py-1 rounded-full transition-colors ${
                viewMode === 'physical'
                  ? 'bg-accent text-white font-medium'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Física
            </button>
          </div>

          <div
            role="group"
            aria-label="Modo de proyección"
            className="inline-flex rounded-full bg-white/90 backdrop-blur-md p-0.5 shadow-sm text-xs"
          >
            <button
              type="button"
              onClick={() => switchRenderMode('2d')}
              title="Vista rápida en 2D"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors ${
                renderMode === '2d'
                  ? 'bg-paper-warm text-ink font-medium'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>2D</span>
            </button>
            <button
              type="button"
              disabled={webglUnsupported}
              onPointerEnter={preload3D}
              onFocus={preload3D}
              onClick={() => switchRenderMode('3d')}
              title={webglUnsupported ? 'WebGL no disponible en este dispositivo' : 'Activar Globo 3D bajo demanda'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors ${
                renderMode === '3d'
                  ? 'bg-accent text-white font-medium'
                  : 'text-ink-muted hover:text-ink disabled:opacity-40 disabled:cursor-not-allowed'
              }`}
            >
              <Globe2 className="w-3.5 h-3.5" />
              <span>3D</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowBorders((v) => !v)}
            aria-pressed={showBorders}
            title="Mostrar u ocultar fronteras internacionales"
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs bg-white/90 backdrop-blur-md shadow-sm transition-colors ${
              showBorders ? 'text-ink font-medium' : 'text-ink-subtle hover:text-ink'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Fronteras</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            aria-pressed={showLabels}
            title="Mostrar u ocultar etiquetas geográficas"
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs bg-white/90 backdrop-blur-md shadow-sm transition-colors ${
              showLabels ? 'text-ink font-medium' : 'text-ink-subtle hover:text-ink'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Etiquetas</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHydrology((v) => !v)}
            aria-pressed={showHydrology}
            title="Mostrar u ocultar ríos y lagos principales"
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs bg-white/90 backdrop-blur-md shadow-sm transition-colors ${
              showHydrology ? 'text-accent font-medium ring-1 ring-accent/25' : 'text-ink-subtle hover:text-ink'
            }`}
          >
            <Waves className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Hidrografía</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHistoricalRoutes((v) => !v)}
            aria-pressed={showHistoricalRoutes}
            title="Mostrar grandes rutas marítimas y comerciales históricas"
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs bg-white/90 backdrop-blur-md shadow-sm transition-colors ${
              showHistoricalRoutes ? 'text-progress font-medium ring-1 ring-progress/30' : 'text-ink-subtle hover:text-ink'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Rutas</span>
          </button>

          <button
            type="button"
            onClick={() => setShowConnections((v) => !v)}
            aria-pressed={showConnections}
            title="Mostrar arcos de conexiones históricas entre lugares"
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs bg-white/90 backdrop-blur-md shadow-sm transition-colors ${
              showConnections ? 'text-ink font-medium' : 'text-ink-subtle hover:text-ink'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Conexiones</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMeasureMode((v) => {
                const next = !v;
                if (!next) setMeasurePoints([]);
                else setSelectedPlace(null);
                return next;
              });
            }}
            aria-pressed={measureMode}
            title="Medir distancia ortodrómica entre dos lugares"
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs backdrop-blur-md shadow-sm transition-colors ${
              measureMode
                ? 'bg-amber-700 text-white font-medium'
                : 'bg-white/90 text-ink-subtle hover:text-ink'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Distancia</span>
          </button>

          {/* Selector de tema histórico accesible también en móvil */}
          {availableThemes.length > 0 && (
            <select
              aria-label="Resaltar tema histórico en el mapa"
              value={activeTheme}
              onChange={(e) => setActiveTheme(e.target.value)}
              className="md:hidden h-7 max-w-[140px] rounded-full bg-white/90 backdrop-blur-md shadow-sm px-2.5 text-[11px] text-ink focus:outline-none focus:ring-1 focus:ring-accent/30"
            >
              <option value="">Tema: Todos</option>
              {availableThemes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}
        </div>

        {webglUnsupported && (
          <p className="pointer-events-auto max-w-xs text-[11px] bg-white/92 rounded-full px-3 py-1 text-ink-muted shadow-xs">
            Vista 2D activada por compatibilidad WebGL.
          </p>
        )}
      </div>

      {/* Panel flotante de medición de distancia ortodrómica */}
      {measureMode && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2 rounded-full bg-white/96 backdrop-blur-md shadow-lg text-xs text-ink max-w-[92vw]">
          <Ruler className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          {measurePoints.length === 0 ? (
            <span className="text-ink-muted">Selecciona el primer lugar en el mapa</span>
          ) : measurePoints.length === 1 ? (
            <span className="truncate">
              <strong className="font-semibold">{measurePoints[0].name}</strong> → selecciona el destino
            </span>
          ) : (
            <span className="truncate">
              <strong className="font-semibold">{measurePoints[0].name}</strong> ↔{' '}
              <strong className="font-semibold">{measurePoints[1].name}</strong>:{' '}
              <span className="font-semibold text-amber-800">
                {measuredDistance?.km.toLocaleString('es-ES')} km
              </span>{' '}
              <span className="text-ink-subtle">
                ({measuredDistance?.nm.toLocaleString('es-ES')} mn)
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              if (measurePoints.length > 0) setMeasurePoints([]);
              else setMeasureMode(false);
            }}
            aria-label="Limpiar o cerrar regla de distancia"
            className="p-0.5 text-ink-subtle hover:text-ink"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Leyenda flotante genérica + filtro de tema histórico */}
      <div className="hidden md:flex absolute bottom-4 left-4 z-20 items-center gap-3.5 bg-white/88 backdrop-blur-md rounded-full px-4 py-1.5 text-[11px] text-ink-muted shadow-sm">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-published inline-block" />
          Publicado ({publishedCount})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-progress inline-block" />
          En investigación ({inProgressCount})
        </span>
        {availableThemes.length > 0 && (
          <select
            aria-label="Resaltar tema histórico en el mapa"
            value={activeTheme}
            onChange={(e) => setActiveTheme(e.target.value)}
            className="bg-paper-soft hover:bg-paper-warm text-[11px] text-ink rounded-full px-2.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-accent/30 cursor-pointer"
          >
            <option value="">Tema histórico: Todos</option>
            {availableThemes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        )}
        <a
          href={withBase('/biblioteca/', baseUrl)}
          className="text-accent hover:underline underline-offset-2 font-medium"
        >
          Ver biblioteca →
        </a>
      </div>

      {/* Controles flotantes de zoom */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-1 bg-white/92 backdrop-blur-md rounded-full p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => controllerRef.current?.zoomIn()}
          aria-label="Acercar cámara"
          title="Acercar"
          className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-paper-soft transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => controllerRef.current?.zoomOut()}
          aria-label="Alejar cámara"
          title="Alejar"
          className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-paper-soft transition-colors"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setSelectedPlace(null);
            controllerRef.current?.resetView();
          }}
          aria-label="Restablecer vista global"
          title="Vista global"
          className="p-2 rounded-full text-ink-muted hover:text-ink hover:bg-paper-soft transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      <PlacePanel
        place={selectedPlace}
        baseUrl={baseUrl}
        onClose={() => setSelectedPlace(null)}
      />
    </div>
  );
};
