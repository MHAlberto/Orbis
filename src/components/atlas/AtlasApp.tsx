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
  const [extraIndex, setExtraIndex] = useState<CountryGeoProperties[] | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(null);

  const indexRequestedRef = useRef(false);
  const controllerRef = useRef<GlobeController | null>(null);

  useEffect(() => {
    if (!isWebGLAvailable()) {
      setWebglUnsupported(true);
      setRenderMode('2d');
    }
  }, []);

  // Carga única de polígonos optimizados 110m (209 KB): 60fps constantes sin congelaciones al acercar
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

  const handle3DCameraChange = useCallback((_altitude: number) => {
    // Mantenemos polígonos ligeros 110m en tiempo real para evitar congelaciones de triangulación al hacer zoom
  }, []);

  // Catálogo unificado de búsqueda (110m instantáneo + 241 territorios bajo demanda)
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
    }
  }, [searchablePlaces, ensureFullSearchIndex]);

  const handleSelectPlace = useCallback((place: SelectedPlace) => {
    setSelectedPlace(place);
    controllerRef.current?.focusPlace(place);
  }, []);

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
          <Globe3DView
            countries={countries110m}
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
          countries={countries110m}
          features={GEOGRAPHIC_FEATURES}
          articles={articles}
          viewMode={viewMode}
          showBorders={showBorders}
          showLabels={showLabels}
          selectedPlace={selectedPlace}
          baseUrl={baseUrl}
          onSelectPlace={handleSelectPlace}
          controllerRef={controllerRef}
        />
      )}

      {/* Controles flotantes minimalistas sin navbar */}
      <div className="absolute top-4 left-4 right-4 md:right-auto z-20 flex flex-col gap-2.5 pointer-events-none">
        <div className="flex items-center gap-3 pointer-events-auto">
          <span className="font-serif text-xl font-semibold tracking-tight text-ink select-none bg-white/88 backdrop-blur-md px-3.5 py-1.5 rounded-full shadow-xs">
            Orbis
          </span>
          <a
            href={withBase('/biblioteca/', baseUrl)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/88 backdrop-blur-md shadow-xs text-xs font-medium text-ink-muted hover:text-accent transition-colors"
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

      {/* Leyenda flotante genérica (sin fijación a ningún país) */}
      <div className="hidden md:flex absolute bottom-4 left-4 z-20 items-center gap-4 bg-white/88 backdrop-blur-md rounded-full px-4 py-1.5 text-[11px] text-ink-muted shadow-sm">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-published inline-block" />
          Publicado ({publishedCount})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-progress inline-block" />
          En investigación ({inProgressCount})
        </span>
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
