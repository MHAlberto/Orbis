import React, { useMemo, useState } from 'react';
import { ArrowRight, Compass, RotateCcw, Search } from 'lucide-react';
import type { ArticleSummary, ResearchStatus } from '@/types/atlas';
import { normalizeQuery } from '@/lib/atlas-utils';
import { withBase } from '@/lib/paths';

interface LibraryExplorerProps {
  entries: ArticleSummary[];
  baseUrl: string;
}

const STATUS_OPTIONS: ResearchStatus[] = ['Publicado', 'En investigación', 'Pendiente'];

export const LibraryExplorer: React.FC<LibraryExplorerProps> = ({ entries, baseUrl }) => {
  const [query, setQuery] = useState('');
  const [continent, setContinent] = useState('');
  const [country, setCountry] = useState('');
  const [region, setRegion] = useState('');
  const [featureType, setFeatureType] = useState('');
  const [theme, setTheme] = useState('');
  const [status, setStatus] = useState('');

  const filterOptions = useMemo(() => {
    const uniq = (values: (string | undefined)[]) =>
      Array.from(new Set(values.filter((v): v is string => Boolean(v && v.trim())))).sort((a, b) =>
        a.localeCompare(b, 'es'),
      );

    return {
      continents: uniq(entries.map((e) => e.continent)),
      countries: uniq(entries.map((e) => e.country)),
      regions: uniq(entries.map((e) => e.region)),
      featureTypes: uniq(entries.map((e) => e.featureType)),
      themes: uniq(entries.flatMap((e) => e.historicalThemes)),
    };
  }, [entries]);

  const counts = useMemo(() => {
    return {
      total: entries.length,
      published: entries.filter((e) => e.status === 'Publicado').length,
      inProgress: entries.filter((e) => e.status === 'En investigación').length,
      pending: entries.filter((e) => e.status === 'Pendiente').length,
    };
  }, [entries]);

  const filtered = useMemo(() => {
    const q = normalizeQuery(query);

    return entries.filter((item) => {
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
  }, [entries, query, continent, country, region, featureType, theme, status]);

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

      {/* Resultados abiertos sin cajitas ni bordes */}
      <section aria-label="Lista de investigaciones">
        <p className="text-xs text-ink-subtle mb-6">
          Mostrando <strong className="text-ink font-medium">{filtered.length}</strong> de{' '}
          {entries.length} registros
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
                        <span
                          className={`fi fi-${item.iso2.toLowerCase()} orbis-flag text-xl`}
                          aria-hidden="true"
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
                          <span
                            key={t}
                            className="px-2.5 py-0.5 text-[11px] bg-accent-soft/65 rounded-full text-accent"
                          >
                            {t}
                          </span>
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
