import React, { useMemo, useState } from 'react';
import { ArrowRight, RotateCcw, Search } from 'lucide-react';
import { normalizeQuery } from '@/lib/atlas-utils';
import { withBase } from '@/lib/paths';

export interface WorldTimelineEvent {
  id: string;
  period: string;
  sortYear: number;
  era?: string;
  color: string;
  title: string;
  context?: string;
  impact: string;
  articleTitle: string;
  articleUrl: string;
  iso2?: string;
  continent: string;
  region: string;
}

interface ChronologyExplorerProps {
  events: WorldTimelineEvent[];
  baseUrl: string;
}

const EPOCHS = [
  { id: 'pre1500', label: 'Hasta 1499', test: (y: number) => y < 1500 },
  { id: '1500-1799', label: 'Siglos XVI–XVIII', test: (y: number) => y >= 1500 && y < 1800 },
  { id: '1800-1899', label: 'Siglo XIX', test: (y: number) => y >= 1800 && y < 1900 },
  { id: '1900-1999', label: 'Siglo XX', test: (y: number) => y >= 1900 && y < 2000 },
  { id: '2000+', label: 'Siglo XXI', test: (y: number) => y >= 2000 },
];

export const ChronologyExplorer: React.FC<ChronologyExplorerProps> = ({ events, baseUrl }) => {
  const [query, setQuery] = useState('');
  const [place, setPlace] = useState('');
  const [epoch, setEpoch] = useState('');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');

  const places = useMemo(
    () => Array.from(new Set(events.map((e) => e.articleTitle))).sort((a, b) => a.localeCompare(b, 'es')),
    [events],
  );

  const filtered = useMemo(() => {
    const q = normalizeQuery(query);
    const epObj = EPOCHS.find((ep) => ep.id === epoch);

    return events
      .filter((ev) => {
        if (place && ev.articleTitle !== place) return false;
        if (epObj && !epObj.test(ev.sortYear)) return false;
        if (q) {
          const hay = normalizeQuery(
            `${ev.period} ${ev.era ?? ''} ${ev.title} ${ev.context ?? ''} ${ev.impact} ${ev.articleTitle}`,
          );
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (order === 'asc' ? a.sortYear - b.sortYear : b.sortYear - a.sortYear));
  }, [events, query, place, epoch, order]);

  const hasFilters = Boolean(query || place || epoch);

  return (
    <div className="space-y-8">
      <section aria-label="Filtros de la cronología" className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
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
              placeholder="Buscar acontecimiento, año, personaje o tratado..."
              aria-label="Buscar en la cronología mundial"
              className="w-full h-11 pl-10 pr-4 text-sm bg-paper-soft rounded-full text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-accent/25"
            />
          </div>

          <select
            aria-label="Filtrar por territorio"
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            className="h-11 px-4 text-xs bg-paper-soft rounded-full text-ink focus:outline-none focus:ring-2 focus:ring-accent/25"
          >
            <option value="">Territorio: Todos</option>
            {places.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Orden cronológico"
            value={order}
            onChange={(e) => setOrder(e.target.value as 'asc' | 'desc')}
            className="h-11 px-4 text-xs bg-paper-soft rounded-full text-ink focus:outline-none focus:ring-2 focus:ring-accent/25"
          >
            <option value="asc">Orden: Antiguo → Reciente</option>
            <option value="desc">Orden: Reciente → Antiguo</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setPlace('');
                setEpoch('');
              }}
              className="inline-flex items-center justify-center gap-1.5 h-11 px-4 text-xs font-medium text-accent bg-accent-soft rounded-full hover:bg-[#dfe9f3] transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpiar</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEpoch('')}
            className={`px-3 py-1 rounded-full text-xs transition-colors ${
              epoch === '' ? 'bg-accent text-white font-medium' : 'bg-paper-soft text-ink-muted hover:text-ink'
            }`}
          >
            Todas las épocas ({events.length})
          </button>
          {EPOCHS.map((ep) => {
            const count = events.filter((e) => ep.test(e.sortYear)).length;
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => setEpoch(epoch === ep.id ? '' : ep.id)}
                className={`px-3 py-1 rounded-full text-xs transition-colors ${
                  epoch === ep.id
                    ? 'bg-accent text-white font-medium'
                    : 'bg-paper-soft text-ink-muted hover:text-ink'
                }`}
              >
                {ep.label} ({count})
              </button>
            );
          })}
        </div>
      </section>

      <p className="text-xs text-ink-subtle">
        Mostrando <strong className="text-ink font-medium">{filtered.length}</strong> hitos
        documentados en los artículos publicados de Orbis.
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-paper-soft py-12 px-6 text-center">
          <p className="font-serif text-lg text-ink">Sin acontecimientos para ese filtro</p>
          <p className="text-xs text-ink-muted mt-1">Prueba otra época o término de búsqueda.</p>
        </div>
      ) : (
        <div role="list" className="space-y-8">
          {filtered.map((ev) => (
            <div
              key={ev.id}
              role="listitem"
              className="grid grid-cols-[18px_1fr] gap-4 items-start"
            >
              <div className="pt-1.5 flex justify-center" aria-hidden="true">
                <span
                  className="w-3.5 h-3.5 rounded-full bg-white flex items-center justify-center"
                  style={{ boxShadow: `0 0 0 2.5px ${ev.color}` }}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: ev.color }} />
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-block font-sans text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full"
                    style={{ backgroundColor: `${ev.color}18`, color: ev.color }}
                  >
                    {ev.period}
                  </span>

                  <a
                    href={withBase(ev.articleUrl, baseUrl)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-paper-soft hover:bg-accent-soft text-[11px] font-medium text-ink transition-colors"
                  >
                    {ev.iso2 && (
                      <img
                        src={withBase(`/flags/${ev.iso2.toLowerCase()}.svg`, baseUrl)}
                        alt=""
                        width={16}
                        height={12}
                        className="orbis-flag h-3 w-auto"
                      />
                    )}
                    <span>{ev.articleTitle}</span>
                    <ArrowRight className="w-3 h-3 text-accent" />
                  </a>

                  {ev.era && <span className="font-sans text-[11px] text-ink-subtle">{ev.era}</span>}
                </div>

                <h2 className="font-serif text-lg font-semibold text-ink mt-1.5 leading-snug">
                  {ev.title}
                </h2>
                {ev.context && (
                  <p className="font-sans text-xs text-ink-subtle mt-0.5 leading-relaxed">
                    {ev.context}
                  </p>
                )}
                <p className="font-serif text-sm text-ink-muted mt-1 leading-relaxed">
                  {ev.impact}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
