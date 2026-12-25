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
    <div className="space-y-8">
      {/* Resumen cuantitativo discreto */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setStatus('')}
          className={`text-left border rounded-md px-4 py-3 transition-colors ${
            status === ''
              ? 'border-accent bg-accent-soft/40'
              : 'border-rule bg-paper-soft/40 hover:border-rule-strong'
          }`}
        >
          <p className="text-[11px] uppercase tracking-wider text-ink-subtle">Total catálogo</p>
          <p className="font-serif text-2xl font-semibold text-ink mt-0.5">{counts.total}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatus(status === 'Publicado' ? '' : 'Publicado')}
          className={`text-left border rounded-md px-4 py-3 transition-colors ${
            status === 'Publicado'
              ? 'border-published bg-published-soft/60'
              : 'border-rule bg-paper-soft/40 hover:border-rule-strong'
          }`}
        >
          <p className="text-[11px] uppercase tracking-wider text-published">Publicados</p>
          <p className="font-serif text-2xl font-semibold text-ink mt-0.5">{counts.published}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatus(status === 'En investigación' ? '' : 'En investigación')}
          className={`text-left border rounded-md px-4 py-3 transition-colors ${
            status === 'En investigación'
              ? 'border-progress bg-progress-soft/60'
              : 'border-rule bg-paper-soft/40 hover:border-rule-strong'
          }`}
        >
          <p className="text-[11px] uppercase tracking-wider text-progress">En investigación</p>
          <p className="font-serif text-2xl font-semibold text-ink mt-0.5">{counts.inProgress}</p>
        </button>

        <button
          type="button"
          onClick={() => setStatus(status === 'Pendiente' ? '' : 'Pendiente')}
          className={`text-left border rounded-md px-4 py-3 transition-colors ${
            status === 'Pendiente'
              ? 'border-ink-muted bg-paper-warm'
              : 'border-rule bg-paper-soft/40 hover:border-rule-strong'
          }`}
        >
          <p className="text-[11px] uppercase tracking-wider text-ink-subtle">Pendientes</p>
          <p className="font-serif text-2xl font-semibold text-ink mt-0.5">{counts.pending}</p>
        </button>
      </div>

      {/* Buscador y barra de 6 filtros */}
      <section
        aria-label="Buscador y filtros de la biblioteca"
        className="border border-rule rounded-md bg-paper-soft/50 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
            />
            <input
              type="text"
              role="searchbox"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por lugar, tema histórico, capital o palabra clave..."
              aria-label="Buscar investigaciones"
              className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-rule-strong rounded-md text-ink placeholder:text-ink-subtle focus:outline-none focus:border-accent"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 text-xs font-medium text-ink-muted hover:text-ink bg-white border border-rule-strong rounded-md transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpiar filtros</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
            label="Accidente geográfico"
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
            label="Estado de investigación"
            value={status}
            options={STATUS_OPTIONS}
            onChange={setStatus}
          />
        </div>
      </section>

      {/* Resultados */}
      <section aria-label="Lista de investigaciones">
        <div className="flex items-center justify-between mb-4 text-xs text-ink-subtle">
          <p>
            Mostrando <strong className="text-ink font-medium">{filtered.length}</strong> de{' '}
            {entries.length} registros
          </p>
        </div>

        {filtered.length === 0 ? (
          <div className="border border-rule rounded-md py-12 px-6 text-center bg-paper-soft/40">
            <p className="font-serif text-lg text-ink">Sin resultados para los filtros actuales</p>
            <p className="text-sm text-ink-muted mt-1">
              Prueba a modificar los criterios de búsqueda o restablece los filtros.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-rule-strong bg-white text-ink hover:bg-paper-soft transition-colors"
            >
              Restablecer filtros
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((item) => {
              const statusStyle = {
                Publicado: 'bg-published-soft text-published border-published/25',
                'En investigación': 'bg-progress-soft text-progress border-progress/25',
                Pendiente: 'bg-paper-warm text-ink-muted border-rule-strong',
              }[item.status];

              const hasArticlePage = Boolean(item.url);
              const articleHref = hasArticlePage ? withBase(item.url, baseUrl) : null;
              const globeHref = withBase(`/?lugar=${encodeURIComponent(item.slug)}`, baseUrl);

              return (
                <article
                  key={`${item.category}-${item.id}`}
                  className="border border-rule rounded-md bg-white p-5 hover:border-rule-strong transition-colors flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-[11px] uppercase tracking-wider text-ink-subtle font-medium">
                        {item.featureType} · {item.continent}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border ${statusStyle}`}
                      >
                        {item.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {item.iso2 && (
                        <span
                          className={`fi fi-${item.iso2.toLowerCase()} orbis-flag text-xl`}
                          aria-hidden="true"
                        />
                      )}
                      <h2 className="font-serif text-xl font-semibold text-ink leading-snug">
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
                      Región: {item.region}
                      {item.capital ? ` · Capital: ${item.capital}` : ''}
                    </p>

                    <p className="font-serif text-sm text-ink-muted leading-relaxed mt-3">
                      {item.summary}
                    </p>

                    {item.historicalThemes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3.5">
                        {item.historicalThemes.map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 text-[11px] bg-paper-soft border border-rule rounded text-ink-muted"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3.5 border-t border-rule flex items-center justify-between gap-3 text-xs">
                    {item.status === 'Publicado' && articleHref ? (
                      <a
                        href={articleHref}
                        className="inline-flex items-center gap-1.5 font-medium text-accent hover:underline underline-offset-3"
                      >
                        <span>Leer artículo</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    ) : item.status === 'En investigación' && articleHref ? (
                      <a
                        href={articleHref}
                        className="inline-flex items-center gap-1.5 font-medium text-progress hover:underline underline-offset-3"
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
    <span className="block text-[11px] uppercase tracking-wider text-ink-subtle mb-1 font-medium">
      {label}
    </span>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full h-9 px-2.5 text-xs bg-white border border-rule-strong rounded-md text-ink focus:outline-none focus:border-accent"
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
