import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Compass, Globe2, RotateCcw, Search } from 'lucide-react';
import type { ArticleSummary, ResearchStatus } from '@/types/atlas';
import { normalizeQuery } from '@/lib/atlas-utils';
import { withBase } from '@/lib/paths';

interface FullTextSection {
  articleTitle: string;
  articleUrl: string;
  iso2?: string;
  status: string;
  sectionTitle: string;
  sectionSlug: string;
  text: string;
}

export interface ContinentProgressItem {
  continent: string;
  total: number;
  published: number;
  inProgress: number;
}

interface LibraryExplorerProps {
  entries: ArticleSummary[];
  worldPendingCountries?: ArticleSummary[];
  continentProgress?: ContinentProgressItem[];
  baseUrl: string;
}

const STATUS_OPTIONS: ResearchStatus[] = ['Publicado', 'En investigación', 'Pendiente'];
type SortMode = 'status' | 'az' | 'za' | 'recent';

const STATUS_ORDER: Record<ResearchStatus, number> = {
  Publicado: 0,
  'En investigación': 1,
  Pendiente: 2,
};

const SPANISH_MONTHS: Record<string, number> = {
  enero: 0,
  febrero: 1,
  marzo: 2,
  abril: 3,
  mayo: 4,
  junio: 5,
  julio: 6,
  agosto: 7,
  septiembre: 8,
  setiembre: 8,
  octubre: 9,
  noviembre: 10,
  diciembre: 11,
};

/** Convierte fechas ISO ("2026-12-25"), prosa española ("25 de diciembre de 2026") o año ("2026") a timestamp */
function parseUpdatedAtMs(raw?: string): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  }
  const es = normalizeQuery(trimmed).match(/^(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})/);
  if (es && es[2] in SPANISH_MONTHS) {
    return Date.UTC(Number(es[3]), SPANISH_MONTHS[es[2]], Number(es[1]));
  }
  const yr = trimmed.match(/\b(\d{4})\b/);
  if (yr) {
    return Date.UTC(Number(yr[1]), 0, 1);
  }
  return 0;
}

export const LibraryExplorer: React.FC<LibraryExplorerProps> = ({
  entries,
  worldPendingCountries = [],
  continentProgress = [],
  baseUrl,
}) => {
  const [query, setQuery] = useState('');
  const [continent, setContinent] = useState('');
  const [country, setCountry] = useState('');
  const [region, setRegion] = useState('');
  const [featureType, setFeatureType] = useState('');
  const [theme, setTheme] = useState('');
  const [status, setStatus] = useState('');
  const [sortBy, setSortBy] = useState<SortMode>('status');
  const [showAllWorld, setShowAllWorld] = useState(false);
  const [urlReady, setUrlReady] = useState(false);
  const [fullTextIndex, setFullTextIndex] = useState<FullTextSection[] | null>(null);
  const indexRequestedRef = useRef(false);

  // Carga diferida del índice estático de texto completo cuando el usuario escribe >= 3 caracteres
  useEffect(() => {
    if (query.trim().length < 3 || fullTextIndex || indexRequestedRef.current) return;
    indexRequestedRef.current = true;
    fetch(withBase('/search-index.json', baseUrl))
      .then((r) => r.json() as Promise<FullTextSection[]>)
      .then((data) => setFullTextIndex(data))
      .catch(() => {
        indexRequestedRef.current = false;
      });
  }, [query, fullTextIndex, baseUrl]);

  const fullTextMatches = useMemo(() => {
    const q = normalizeQuery(query);
    if (q.length < 3 || !fullTextIndex) return [];
    const hits: {
      articleTitle: string;
      articleUrl: string;
      iso2?: string;
      sectionTitle: string;
      sectionSlug: string;
      excerpt: string;
    }[] = [];

    for (const sec of fullTextIndex) {
      const norm = normalizeQuery(sec.text);
      const pos = norm.indexOf(q);
      if (pos === -1) continue;
      const start = Math.max(0, pos - 65);
      const end = Math.min(sec.text.length, pos + q.length + 115);
      const excerpt =
        (start > 0 ? '…' : '') +
        sec.text.slice(start, end).trim() +
        (end < sec.text.length ? '…' : '');
      hits.push({
        articleTitle: sec.articleTitle,
        articleUrl: sec.articleUrl,
        iso2: sec.iso2,
        sectionTitle: sec.sectionTitle,
        sectionSlug: sec.sectionSlug,
        excerpt,
      });
      if (hits.length >= 6) break;
    }
    return hits;
  }, [query, fullTextIndex]);

  // Leer filtros iniciales desde la URL (?tema=..., ?continente=..., ?estado=..., etc.)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('q')) setQuery(params.get('q') || '');
    if (params.get('continente')) setContinent(params.get('continente') || '');
    if (params.get('pais')) setCountry(params.get('pais') || '');
    if (params.get('region')) setRegion(params.get('region') || '');
    if (params.get('accidente')) setFeatureType(params.get('accidente') || '');
    if (params.get('tema')) setTheme(params.get('tema') || '');
    if (params.get('estado')) setStatus(params.get('estado') || '');
    const ord = params.get('orden');
    if (ord === 'az' || ord === 'za' || ord === 'recent' || ord === 'status') {
      setSortBy(ord);
    }
    if (params.get('mundo') === '1') setShowAllWorld(true);
    setUrlReady(true);
  }, []);

  // Sincronizar filtros activos en la URL para poder compartir vistas filtradas
  useEffect(() => {
    if (!urlReady) return;
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (continent) params.set('continente', continent);
    if (country) params.set('pais', country);
    if (region) params.set('region', region);
    if (featureType) params.set('accidente', featureType);
    if (theme) params.set('tema', theme);
    if (status) params.set('estado', status);
    if (sortBy !== 'status') params.set('orden', sortBy);
    if (showAllWorld) params.set('mundo', '1');
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
    window.history.replaceState(null, '', nextUrl);
  }, [urlReady, query, continent, country, region, featureType, theme, status, sortBy, showAllWorld]);

  const activeEntries = useMemo(
    () => (showAllWorld ? [...entries, ...worldPendingCountries] : entries),
    [entries, worldPendingCountries, showAllWorld],
  );

  const filterOptions = useMemo(() => {
    const uniq = (values: (string | undefined)[]) =>
      Array.from(new Set(values.filter((v): v is string => Boolean(v && v.trim())))).sort((a, b) =>
        a.localeCompare(b, 'es'),
      );

    return {
      continents: uniq(activeEntries.map((e) => e.continent)),
      countries: uniq(activeEntries.map((e) => e.country)),
      regions: uniq(activeEntries.map((e) => e.region)),
      featureTypes: uniq(activeEntries.map((e) => e.featureType)),
      themes: uniq(activeEntries.flatMap((e) => e.historicalThemes)),
    };
  }, [activeEntries]);

  const counts = useMemo(() => {
    return {
      total: activeEntries.length,
      published: activeEntries.filter((e) => e.status === 'Publicado').length,
      inProgress: activeEntries.filter((e) => e.status === 'En investigación').length,
      pending: activeEntries.filter((e) => e.status === 'Pendiente').length,
    };
  }, [activeEntries]);

  const filtered = useMemo(() => {
    const q = normalizeQuery(query);

    const list = activeEntries.filter((item) => {
      if (continent && item.continent !== continent) return false;
      if (country && item.country !== country) return false;
      if (region && item.region !== region) return false;
      if (featureType && item.featureType !== featureType) return false;
      if (theme && !item.historicalThemes.includes(theme)) return false;
      if (status && item.status !== status) return false;

      if (q) {
        const haystack = normalizeQuery(
          [
            item.title,
            item.subtitle,
            item.summary,
            item.continent,
            item.region,
            item.country,
            item.capital,
            item.featureType,
            ...item.historicalThemes,
          ]
            .filter(Boolean)
            .join(' '),
        );
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'az') return a.title.localeCompare(b.title, 'es');
      if (sortBy === 'za') return b.title.localeCompare(a.title, 'es');
      if (sortBy === 'recent') {
        const da = parseUpdatedAtMs(a.updatedAt);
        const db = parseUpdatedAtMs(b.updatedAt);
        if (da !== db) return db - da;
      }
      const sDiff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
      if (sDiff !== 0) return sDiff;
      return a.title.localeCompare(b.title, 'es');
    });
  }, [activeEntries, query, continent, country, region, featureType, theme, status, sortBy]);

  const hasActiveFilters = Boolean(
    query || continent || country || region || featureType || theme || status,
  );

  const clearFilters = () => {
    setQuery('');
    setContinent('');
    setCountry('');
    setRegion('');
    setFeatureType('');
    setTheme('');
    setStatus('');
  };

  return (
    <div className="space-y-10">
      {/* Indicadores rápidos sin cajas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatus('')}
          className={`text-left rounded-xl px-4 py-3.5 transition-colors ${
            status === '' ? 'bg-accent-soft' : 'bg-paper-soft/75 hover:bg-paper-soft'
          }`}
        >
          <p className="text-[11px] uppercase tracking-wider text-accent font-medium">Total catálogo</p>
          <p className="font-serif text-3xl font-semibold text-ink mt-1">{counts.total}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatus(status === 'Publicado' ? '' : 'Publicado')}
          className={`text-left rounded-xl px-4 py-3.5 transition-colors ${
            status === 'Publicado' ? 'bg-published-soft' : 'bg-paper-soft/75 hover:bg-paper-soft'
          }`}
        >
          <p className="text-[11px] uppercase tracking-wider text-published font-medium">Publicados</p>
          <p className="font-serif text-3xl font-semibold text-ink mt-1">{counts.published}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatus(status === 'En investigación' ? '' : 'En investigación')}
          className={`text-left rounded-xl px-4 py-3.5 transition-colors ${
            status === 'En investigación' ? 'bg-progress-soft' : 'bg-paper-soft/75 hover:bg-paper-soft'
          }`}
        >
          <p className="text-[11px] uppercase tracking-wider text-progress font-medium">En investigación</p>
          <p className="font-serif text-3xl font-semibold text-ink mt-1">{counts.inProgress}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatus(status === 'Pendiente' ? '' : 'Pendiente')}
          className={`text-left rounded-xl px-4 py-3.5 transition-colors ${
            status === 'Pendiente' ? 'bg-paper-warm' : 'bg-paper-soft/75 hover:bg-paper-soft'
          }`}
        >
          <p className="text-[11px] uppercase tracking-wider text-ink-subtle font-medium">Pendientes</p>
          <p className="font-serif text-3xl font-semibold text-ink mt-1">{counts.pending}</p>
        </button>
      </div>

      {/* Avance del atlas por continente */}
      {continentProgress.length > 0 && (
        <section aria-label="Avance de investigación por continente" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] uppercase tracking-[0.14em] text-ink-subtle font-semibold">
              Cobertura territorial por continente
            </p>
            {worldPendingCountries.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAllWorld((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  showAllWorld
                    ? 'bg-accent text-white'
                    : 'bg-paper-soft text-ink-muted hover:text-ink'
                }`}
              >
                <Globe2 className="w-3.5 h-3.5" />
                <span>
                  {showAllWorld
                    ? `Mostrando todo el mundo (${entries.length + worldPendingCountries.length})`
                    : `Incluir los ${worldPendingCountries.length} territorios pendientes`}
                </span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {continentProgress.map((cp) => {
              const pubPct = cp.total > 0 ? Math.min(100, (cp.published / cp.total) * 100) : 0;
              const isSelected = continent === cp.continent;
              return (
                <button
                  key={cp.continent}
                  type="button"
                  onClick={() => {
                    if (isSelected) {
                      setContinent('');
                    } else {
                      setContinent(cp.continent);
                      if (!showAllWorld && !entries.some((e) => e.continent === cp.continent)) {
                        setShowAllWorld(true);
                      }
                    }
                  }}
                  className={`text-left rounded-xl px-3.5 py-2.5 transition-colors ${
                    isSelected ? 'bg-accent-soft' : 'bg-paper-soft/75 hover:bg-paper-soft'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-ink truncate">{cp.continent}</span>
                    <span className="text-[11px] font-mono text-ink-subtle shrink-0">
                      {cp.published}/{cp.total}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-paper-warm overflow-hidden">
                    <div
                      className="h-full rounded-full bg-published transition-all"
                      style={{ width: `${pubPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Buscador y filtros limpios */}
      <section aria-label="Buscador y filtros de la biblioteca" className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
            />
            <input
              type="text"
              role="searchbox"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por lugar, tema histórico, capital o palabra clave..."
              aria-label="Buscar investigaciones"
              className="w-full h-11 pl-10 pr-4 text-sm bg-paper-soft rounded-full text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-accent/25"
            />
          </div>

          <select
            aria-label="Ordenar resultados"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
            className="h-11 px-4 text-xs bg-paper-soft rounded-full text-ink focus:outline-none focus:ring-2 focus:ring-accent/25 shrink-0"
          >
            <option value="status">Orden: Estado y título</option>
            <option value="az">Orden: A → Z</option>
            <option value="za">Orden: Z → A</option>
            <option value="recent">Orden: Más recientes</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center justify-center gap-1.5 h-11 px-4 text-xs font-medium text-accent bg-accent-soft hover:bg-[#dfe9f3] rounded-full transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpiar filtros</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <FilterSelect
            label="Continente"
            value={continent}
            options={filterOptions.continents}
            onChange={setContinent}
          />
          <FilterSelect
            label="País"
            value={country}
            options={filterOptions.countries}
            onChange={setCountry}
          />
          <FilterSelect
            label="Región"
            value={region}
            options={filterOptions.regions}
            onChange={setRegion}
          />
          <FilterSelect
            label="Accidente"
            value={featureType}
            options={filterOptions.featureTypes}
            onChange={setFeatureType}
          />
          <FilterSelect
            label="Tema histórico"
            value={theme}
            options={filterOptions.themes}
            onChange={setTheme}
          />
          <FilterSelect
            label="Estado"
            value={status}
            options={STATUS_OPTIONS}
            onChange={setStatus}
          />
        </div>
      </section>

      {/* Coincidencias de búsqueda de texto completo dentro de los artículos publicados */}
      {fullTextMatches.length > 0 && (
        <section
          aria-label="Coincidencias dentro del texto de los artículos"
          className="space-y-3"
        >
          <p className="text-[11px] uppercase tracking-[0.14em] text-accent font-semibold">
            Coincidencias dentro de los artículos ({fullTextMatches.length})
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fullTextMatches.map((m, idx) => (
              <a
                key={`${m.articleUrl}-${m.sectionSlug}-${idx}`}
                href={withBase(`${m.articleUrl}#${m.sectionSlug}`, baseUrl)}
                className="group rounded-xl bg-paper-soft hover:bg-accent-soft/70 px-4 py-3.5 transition-colors block"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-accent">
                  {m.iso2 ? (
                    <img
                      src={withBase(`/flags/${m.iso2.toLowerCase()}.svg`, baseUrl)}
                      alt=""
                      width={18}
                      height={13}
                      className="orbis-flag h-3 w-auto"
                    />
                  ) : (
                    <BookOpen className="w-3.5 h-3.5" />
                  )}
                  <span className="font-serif text-sm font-semibold text-ink group-hover:text-accent transition-colors">
                    {m.articleTitle}
                  </span>
                  <span className="text-ink-subtle">·</span>
                  <span className="truncate text-ink-muted">{m.sectionTitle}</span>
                </div>
                <p className="font-serif text-xs text-ink-muted leading-relaxed mt-1.5">
                  {m.excerpt}
                </p>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Resultados abiertos sin cajitas ni bordes */}
      <section aria-label="Lista de investigaciones">
        <p className="text-xs text-ink-subtle mb-6">
          Mostrando <strong className="text-ink font-medium">{filtered.length}</strong> de{' '}
          {activeEntries.length} registros
        </p>

        {filtered.length === 0 ? (
          <div className="rounded-2xl py-12 px-6 text-center bg-paper-soft">
            <p className="font-serif text-lg text-ink">Sin resultados para los filtros actuales</p>
            <p className="text-sm text-ink-muted mt-1">
              Prueba a modificar los criterios de búsqueda o restablece los filtros.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-accent text-white hover:bg-[#152c42] transition-colors"
            >
              Restablecer filtros
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-10">
            {filtered.map((item) => {
              const statusStyle = {
                Publicado: 'bg-published-soft text-published',
                'En investigación': 'bg-progress-soft text-progress',
                Pendiente: 'bg-paper-warm text-ink-muted',
              }[item.status];

              const hasArticlePage = Boolean(item.url);
              const articleHref = hasArticlePage ? withBase(item.url, baseUrl) : null;
              const globeHref = withBase(`/?lugar=${encodeURIComponent(item.slug)}`, baseUrl);

              return (
                <article
                  key={`${item.category}-${item.id}`}
                  className="flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2.5 mb-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-medium rounded-full ${statusStyle}`}
                      >
                        {item.status}
                      </span>
                      <span className="text-[11px] uppercase tracking-wider text-ink-subtle font-medium">
                        {item.featureType} · {item.continent}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {item.iso2 && (
                        <img
                          src={withBase(`/flags/${item.iso2.toLowerCase()}.svg`, baseUrl)}
                          alt=""
                          width={28}
                          height={21}
                          loading="lazy"
                          className="orbis-flag h-5 w-auto"
                        />
                      )}
                      <h2 className="font-serif text-2xl font-semibold text-ink leading-snug">
                        {articleHref && item.status !== 'Pendiente' ? (
                          <a href={articleHref} className="hover:text-accent transition-colors">
                            {item.title}
                          </a>
                        ) : (
                          item.title
                        )}
                      </h2>
                    </div>

                    <p className="text-xs text-ink-subtle mt-1">
                      {item.region}
                      {item.capital ? ` · Capital: ${item.capital}` : ''}
                    </p>

                    <p className="font-serif text-sm text-ink-muted leading-relaxed mt-2.5">
                      {item.summary}
                    </p>

                    {item.historicalThemes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {item.historicalThemes.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTheme(theme === t ? '' : t)}
                            className={`px-2.5 py-0.5 text-[11px] rounded-full transition-colors ${
                              theme === t
                                ? 'bg-accent text-white font-medium'
                                : 'bg-accent-soft/65 text-accent hover:bg-accent-soft'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-5 pt-1 text-xs">
                    {item.status === 'Publicado' && articleHref ? (
                      <a
                        href={articleHref}
                        className="inline-flex items-center gap-1.5 font-semibold text-accent hover:underline underline-offset-4"
                      >
                        <span>Leer artículo</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    ) : item.status === 'En investigación' && articleHref ? (
                      <a
                        href={articleHref}
                        className="inline-flex items-center gap-1.5 font-medium text-progress hover:underline underline-offset-4"
                      >
                        <span>Ver notas en progreso</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-ink-subtle">Pendiente de investigación</span>
                    )}

                    <a
                      href={globeHref}
                      className="inline-flex items-center gap-1 text-ink-muted hover:text-ink transition-colors"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Ver en el globo</span>
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

interface FilterSelectProps {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}

const FilterSelect: React.FC<FilterSelectProps> = ({ label, value, options, onChange }) => (
  <label className="block">
    <span className="block text-[10.5px] uppercase tracking-wider text-ink-subtle mb-1 font-medium">
      {label}
    </span>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full h-9 px-3 text-xs bg-paper-soft rounded-xl text-ink focus:outline-none focus:ring-2 focus:ring-accent/25"
    >
      <option value="">Todos</option>
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
    </select>
  </label>
);
