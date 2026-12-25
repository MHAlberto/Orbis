import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Globe2, Layers, Map as MapIcon, Minus, Plus, RotateCcw, Tag } from 'lucide-react';
import type {
  ArticleSummary,
  CountryGeoCollection,
  CountryGeoFeature,
  CountryGeoProperties,
  SelectedPlace,
} from '@/types/atlas';
import { GEOGRAPHIC_FEATURES } from '@/data/geographic-features';
import {
  countryToSelectedPlace,
  featureToSelectedPlace,
  normalizeQuery,
} from '@/lib/atlas-utils';
import { isWebGLAvailable } from '@/lib/webgl';
import { withBase } from '@/lib/paths';
import { Globe3DView, type GlobeController } from './Globe3DView';
import { Map2DFallback } from './Map2DFallback';
import { SearchBar } from './SearchBar';
import { PlacePanel } from './PlacePanel';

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
  const [renderMode, setRenderMode] = useState<'3d' | '2d'>('3d');
  const [webglUnsupported, setWebglUnsupported] = useState(false);
  const [viewMode, setViewMode] = useState<'political' | 'physical'>('political');
  const [showBorders, setShowBorders] = useState(true);
  const [showLabels, setShowLabels] = useState(true);

  const [countries110m, setCountries110m] = useState<CountryGeoFeature[]>([]);
  const [countries50m, setCountries50m] = useState<CountryGeoFeature[] | null>(null);
  const [extraIndex, setExtraIndex] = useState<CountryGeoProperties[] | null>(null);
  const [useDetailedPolygons, setUseDetailedPolygons] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(null);

  const detailRequestedRef = useRef(false);
  const indexRequestedRef = useRef(false);
  const controllerRef = useRef<GlobeController | null>(null);

  useEffect(() => {
    if (!isWebGLAvailable()) {
      setWebglUnsupported(true);
      setRenderMode('2d');
    }
  }, []);

  // Carga inicial única y precargada: solo countries-110m.geojson (209 KB)
  useEffect(() => {
    let active = true;

    fetch(withBase('/data/countries-110m.geojson', baseUrl))
      .then((r) => r.json() as Promise<CountryGeoCollection>)
      .then((geo110) => {
        if (!active) return;
        setCountries110m(geo110.features);
      })
      .catch((err) => {
        console.error('Error al cargar los datos geográficos iniciales:', err);
      });

    return () => {
      active = false;
    };
  }, [baseUrl]);

  // Carga diferida del índice completo de 241 territorios al interactuar con la búsqueda
  const ensureFullSearchIndex = useCallback(() => {
    if (indexRequestedRef.current || extraIndex) return;
    indexRequestedRef.current = true;
    fetch(withBase('/data/countries-index.json', baseUrl))
      .then((r) => r.json() as Promise<CountryGeoProperties[]>)
      .then((data) => setExtraIndex(data))
      .catch(() => {
        indexRequestedRef.current = false;
      });
  }, [baseUrl, extraIndex]);

  // Carga diferida de polígonos detallados 50m únicamente en acercamiento profundo
  const ensureDetailedPolygons = useCallback(() => {
    if (detailRequestedRef.current || countries50m) return;
    detailRequestedRef.current = true;
    setLoadingDetail(true);

    fetch(withBase('/data/countries-50m.geojson', baseUrl))
      .then((r) => r.json() as Promise<CountryGeoCollection>)
      .then((geo50) => {
        setCountries50m(geo50.features);
      })
      .catch((err) => {
        console.warn('No se pudo cargar el nivel de detalle 50m:', err);
        detailRequestedRef.current = false;
      })
      .finally(() => {
        setLoadingDetail(false);
      });
  }, [baseUrl, countries50m]);

  const handle3DCameraChange = useCallback(
    (altitude: number) => {
      if (altitude < 0.72) {
        ensureDetailedPolygons();
        setUseDetailedPolygons(true);
      } else if (altitude > 0.98) {
        setUseDetailedPolygons(false);
      }
    },
    [ensureDetailedPolygons],
  );

  const handle2DZoomChange = useCallback(
    (zoom: number) => {
      if (zoom >= 3.2) {
        ensureDetailedPolygons();
        setUseDetailedPolygons(true);
      } else if (zoom < 2.4) {
        setUseDetailedPolygons(false);
      }
    },
    [ensureDetailedPolygons],
  );

  const activeCountries = useMemo(() => {
    if (useDetailedPolygons && countries50m) return countries50m;
    return countries110m;
  }, [useDetailedPolygons, countries50m, countries110m]);

  // Catálogo unificado de búsqueda (primero 110m instantáneo, ampliado bajo demanda con 241 territorios)
  const searchablePlaces = useMemo<SelectedPlace[]>(() => {
    const map = new Map<string, SelectedPlace>();
    const sourceCountries =
      extraIndex ?? countries110m.map((f) => f.properties).filter((p) => p.iso3 !== 'ATA');

    for (const c of sourceCountries) {
      const place = countryToSelectedPlace(c, articles);
      map.set(`${place.category}:${place.slug}`, place);
    }

    for (const f of GEOGRAPHIC_FEATURES) {
      const place = featureToSelectedPlace(f, articles);
      const key = `${place.category}:${place.slug}`;
      if (!map.has(key)) {
        map.set(key, place);
      }
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [extraIndex, countries110m, articles]);

  // Selección automática si llega ?lugar=<slug> en la URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const lugar = params.get('lugar');
    if (!lugar) return;
    ensureFullSearchIndex();
    if (searchablePlaces.length === 0) return;

    const targetNorm = normalizeQuery(lugar);
    const found = searchablePlaces.find(
      (p) => normalizeQuery(p.slug) === targetNorm || normalizeQuery(p.name) === targetNorm,
    );
    if (found) {
      setSelectedPlace(found);
      if (found.featureType === 'País' && found.pop && found.pop < 8_000_000) {
        ensureDetailedPolygons();
        setUseDetailedPolygons(true);
      }
    }
  }, [searchablePlaces, ensureDetailedPolygons, ensureFullSearchIndex]);

  const handleSelectPlace = useCallback(
    (place: SelectedPlace) => {
      setSelectedPlace(place);
      if (
        place.featureType === 'Isla' ||
        place.featureType === 'Capital' ||
        (place.pop && place.pop < 10_000_000)
      ) {
        ensureDetailedPolygons();
        setUseDetailedPolygons(true);
      }
      controllerRef.current?.focusPlace(place);
    },
    [ensureDetailedPolygons],
  );

  const handleWebGLError = useCallback(() => {
    setWebglUnsupported(true);
    setRenderMode('2d');
  }, []);

  const jamaicaEntry = useMemo(
    () => searchablePlaces.find((p) => p.slug === 'jamaica') ?? null,
    [searchablePlaces],
  );

  return (
    <div className="relative w-full h-full bg-white overflow-hidden">
      {/* Lienzo principal a pantalla completa (100dvh, sin navbar) */}
      {renderMode === '3d' ? (
        <GlobeErrorBoundary onError={handleWebGLError}>
          <Globe3DView
            countries={activeCountries}
            features={GEOGRAPHIC_FEATURES}
            articles={articles}
            viewMode={viewMode}
            showBorders={showBorders}
            showLabels={showLabels}
            selectedPlace={selectedPlace}
            baseUrl={baseUrl}
            onSelectPlace={handleSelectPlace}
            onCameraChange={handle3DCameraChange}
            onWebGLError={handleWebGLError}
            controllerRef={controllerRef}
          />
        </GlobeErrorBoundary>
      ) : (
        <Map2DFallback
          countries={activeCountries}
          features={GEOGRAPHIC_FEATURES}
          articles={articles}
          viewMode={viewMode}
          showBorders={showBorders}
          showLabels={showLabels}
          selectedPlace={selectedPlace}
          baseUrl={baseUrl}
          onSelectPlace={handleSelectPlace}
          onZoomChange={handle2DZoomChange}
          controllerRef={controllerRef}
        />
      )}

      {/* Controles flotantes minimalistas sin navbar ni cajas pesadas */}
      <div className="absolute top-4 left-4 right-4 md:right-auto z-20 flex flex-col gap-2.5 pointer-events-none">
        <div className="flex items-center gap-3 pointer-events-auto">
          <span className="font-serif text-xl font-semibold tracking-tight text-ink select-none bg-white/85 backdrop-blur-md px-3 py-1.5 rounded-full shadow-xs">
            Orbis
          </span>
          <a
            href={withBase('/biblioteca/', baseUrl)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/88 backdrop-blur-md shadow-xs text-xs font-medium text-ink-muted hover:text-accent transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Biblioteca</span>
          </a>
        </div>

        <div className="pointer-events-auto" onFocus={ensureFullSearchIndex}>
          <SearchBar places={searchablePlaces} onSelect={handleSelectPlace} />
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
              disabled={webglUnsupported}
              onClick={() => setRenderMode('3d')}
              title={webglUnsupported ? 'WebGL no disponible en este dispositivo' : 'Globo 3D'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors ${
                renderMode === '3d'
                  ? 'bg-paper-warm text-ink font-medium'
                  : 'text-ink-muted hover:text-ink disabled:opacity-40 disabled:cursor-not-allowed'
              }`}
            >
              <Globe2 className="w-3.5 h-3.5" />
              <span>3D</span>
            </button>
            <button
              type="button"
              onClick={() => setRenderMode('2d')}
              title="Vista alternativa en 2D"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors ${
                renderMode === '2d'
                  ? 'bg-paper-warm text-ink font-medium'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>2D</span>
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
        </div>

        {webglUnsupported && (
          <p className="pointer-events-auto max-w-xs text-[11px] bg-white/92 rounded-full px-3 py-1 text-ink-muted shadow-xs">
            Vista 2D activada por compatibilidad WebGL.
          </p>
        )}
      </div>

      {/* Leyenda flotante sin borde ni líneas divisorias */}
      <div className="hidden md:flex absolute bottom-4 left-4 z-20 items-center gap-4 bg-white/88 backdrop-blur-md rounded-full px-4 py-1.5 text-[11px] text-ink-muted shadow-sm">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-published inline-block" />
          Publicado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-progress inline-block" />
          En investigación
        </span>
        <span className="text-ink-subtle">
          {loadingDetail
            ? 'Detalle 1:50M...'
            : useDetailedPolygons && countries50m
              ? '1:50M'
              : '1:110M'}
        </span>
        {jamaicaEntry && !selectedPlace && (
          <button
            type="button"
            onClick={() => handleSelectPlace(jamaicaEntry)}
            className="text-accent hover:underline underline-offset-2 font-medium"
          >
            Explorar Jamaica →
          </button>
        )}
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

      {/* Panel limpio sin líneas divisorias */}
      <PlacePanel
        place={selectedPlace}
        baseUrl={baseUrl}
        onClose={() => setSelectedPlace(null)}
      />
    </div>
  );
};
