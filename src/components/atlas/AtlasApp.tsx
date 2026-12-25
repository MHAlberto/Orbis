import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe2, Layers, Map as MapIcon, Minus, Plus, RotateCcw, Tag } from 'lucide-react';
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
  const [countriesIndex, setCountriesIndex] = useState<CountryGeoProperties[]>([]);
  const [useDetailedPolygons, setUseDetailedPolygons] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(null);

  const detailRequestedRef = useRef(false);
  const controllerRef = useRef<GlobeController | null>(null);

  // Detección de soporte WebGL al montar
  useEffect(() => {
    if (!isWebGLAvailable()) {
      setWebglUnsupported(true);
      setRenderMode('2d');
    }
  }, []);

  // Carga inicial ligera: GeoJSON simplificado 110m + índice de búsqueda
  useEffect(() => {
    let active = true;

    Promise.all([
      fetch(withBase('/data/countries-110m.geojson', baseUrl)).then((r) =>
        r.json() as Promise<CountryGeoCollection>,
      ),
      fetch(withBase('/data/countries-index.json', baseUrl)).then((r) =>
        r.json() as Promise<CountryGeoProperties[]>,
      ),
    ])
      .then(([geo110, indexData]) => {
        if (!active) return;
        setCountries110m(geo110.features);
        setCountriesIndex(indexData);
      })
      .catch((err) => {
        console.error('Error al cargar los datos geográficos iniciales:', err);
      });

    return () => {
      active = false;
    };
  }, [baseUrl]);

  // Carga diferida de polígonos detallados 50m únicamente al acercar la cámara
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
      if (altitude < 1.15) {
        ensureDetailedPolygons();
        setUseDetailedPolygons(true);
      } else if (altitude > 1.38) {
        setUseDetailedPolygons(false);
      }
    },
    [ensureDetailedPolygons],
  );

  const handle2DZoomChange = useCallback(
    (zoom: number) => {
      if (zoom >= 2.8) {
        ensureDetailedPolygons();
        setUseDetailedPolygons(true);
      } else if (zoom < 2.2) {
        setUseDetailedPolygons(false);
      }
    },
    [ensureDetailedPolygons],
  );

  const activeCountries = useMemo(() => {
    if (useDetailedPolygons && countries50m) return countries50m;
    return countries110m;
  }, [useDetailedPolygons, countries50m, countries110m]);

  // Catálogo unificado para búsqueda instantánea (países + accidentes geográficos)
  const searchablePlaces = useMemo<SelectedPlace[]>(() => {
    const map = new Map<string, SelectedPlace>();

    for (const c of countriesIndex) {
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
  }, [countriesIndex, articles]);

  // Selección automática si llega ?lugar=<slug> en la URL
  useEffect(() => {
    if (searchablePlaces.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const lugar = params.get('lugar');
    if (!lugar) return;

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
  }, [searchablePlaces, ensureDetailedPolygons]);

  const handleSelectPlace = useCallback(
    (place: SelectedPlace) => {
      setSelectedPlace(place);
      if (place.featureType === 'Isla' || place.featureType === 'Capital' || (place.pop && place.pop < 10_000_000)) {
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
      {/* Lienzo principal del globo 3D o vista alternativa 2D */}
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

      {/* Barra superior izquierda: buscador y controles de vista */}
      <div className="absolute top-3 left-3 right-3 md:right-auto md:top-4 md:left-4 z-20 flex flex-col gap-2 pointer-events-none">
        <div className="pointer-events-auto">
          <SearchBar places={searchablePlaces} onSelect={handleSelectPlace} />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          {/* Selector Vista política / Vista física */}
          <div
            role="group"
            aria-label="Tipo de mapa"
            className="inline-flex rounded-md border border-rule-strong bg-white/95 backdrop-blur-sm p-0.5 shadow-xs text-xs"
          >
            <button
              type="button"
              onClick={() => setViewMode('political')}
              className={`px-2.5 py-1 rounded-[4px] transition-colors ${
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
              className={`px-2.5 py-1 rounded-[4px] transition-colors ${
                viewMode === 'physical'
                  ? 'bg-accent text-white font-medium'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Física
            </button>
          </div>

          {/* Selector Globo 3D / Mapa 2D */}
          <div
            role="group"
            aria-label="Modo de proyección"
            className="inline-flex rounded-md border border-rule-strong bg-white/95 backdrop-blur-sm p-0.5 shadow-xs text-xs"
          >
            <button
              type="button"
              disabled={webglUnsupported}
              onClick={() => setRenderMode('3d')}
              title={webglUnsupported ? 'WebGL no disponible en este dispositivo' : 'Globo 3D'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[4px] transition-colors ${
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
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[4px] transition-colors ${
                renderMode === '2d'
                  ? 'bg-paper-warm text-ink font-medium'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>2D</span>
            </button>
          </div>

          {/* Toggles discretos de fronteras y etiquetas */}
          <button
            type="button"
            onClick={() => setShowBorders((v) => !v)}
            aria-pressed={showBorders}
            title="Mostrar u ocultar fronteras internacionales"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs bg-white/95 backdrop-blur-sm shadow-xs transition-colors ${
              showBorders
                ? 'border-rule-strong text-ink font-medium'
                : 'border-rule text-ink-subtle hover:text-ink'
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
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs bg-white/95 backdrop-blur-sm shadow-xs transition-colors ${
              showLabels
                ? 'border-rule-strong text-ink font-medium'
                : 'border-rule text-ink-subtle hover:text-ink'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Etiquetas</span>
          </button>
        </div>

        {webglUnsupported && (
          <p className="pointer-events-auto max-w-xs text-[11px] bg-white/95 border border-rule rounded px-2.5 py-1.5 text-ink-muted shadow-xs">
            Vista 2D activada automáticamente por compatibilidad WebGL del dispositivo.
          </p>
        )}
      </div>

      {/* Leyenda académica discreta (esquina inferior izquierda en escritorio) */}
      <div className="hidden md:flex absolute bottom-4 left-4 z-20 items-center gap-4 bg-white/92 backdrop-blur-sm border border-rule rounded-md px-3.5 py-2 text-[11px] text-ink-muted shadow-xs">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#c9decb] border border-published inline-block" />
          Publicado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#efe3c4] border border-progress inline-block" />
          En investigación
        </span>
        <span className="text-rule-strong">|</span>
        <span className="text-ink-subtle">
          {loadingDetail
            ? 'Cargando detalle 1:50M...'
            : useDetailedPolygons && countries50m
              ? 'Cartografía 1:50M'
              : 'Cartografía 1:110M'}
        </span>
        {jamaicaEntry && !selectedPlace && (
          <>
            <span className="text-rule-strong">|</span>
            <button
              type="button"
              onClick={() => handleSelectPlace(jamaicaEntry)}
              className="text-accent hover:underline underline-offset-2 font-medium"
            >
              Explorar Jamaica
            </button>
          </>
        )}
      </div>

      {/* Controles minimalistas de zoom y reinicio */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-1 bg-white/95 backdrop-blur-sm border border-rule-strong rounded-md p-1 shadow-xs">
        <button
          type="button"
          onClick={() => controllerRef.current?.zoomIn()}
          aria-label="Acercar cámara"
          title="Acercar"
          className="p-2 rounded text-ink-muted hover:text-ink hover:bg-paper-soft transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => controllerRef.current?.zoomOut()}
          aria-label="Alejar cámara"
          title="Alejar"
          className="p-2 rounded text-ink-muted hover:text-ink hover:bg-paper-soft transition-colors"
        >
          <Minus className="w-4 h-4" />
        </button>
        <div className="h-px bg-rule mx-1" />
        <button
          type="button"
          onClick={() => {
            setSelectedPlace(null);
            controllerRef.current?.resetView();
          }}
          aria-label="Restablecer vista global"
          title="Vista global"
          className="p-2 rounded text-ink-muted hover:text-ink hover:bg-paper-soft transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Panel de información del lugar seleccionado */}
      <PlacePanel
        place={selectedPlace}
        baseUrl={baseUrl}
        onClose={() => setSelectedPlace(null)}
      />
    </div>
  );
};
