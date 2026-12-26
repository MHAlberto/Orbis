import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Search, X } from 'lucide-react';
import type { SelectedPlace } from '@/types/atlas';
import { SEARCH_ALIASES } from '@/data/search-aliases';
import { normalizeQuery } from '@/lib/atlas-utils';
import { withBase } from '@/lib/paths';

interface SearchBarProps {
  places: SelectedPlace[];
  baseUrl: string;
  onSelect: (place: SelectedPlace) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export const SearchBar: React.FC<SearchBarProps> = ({ places, baseUrl, onSelect, inputRef }) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const q = normalizeQuery(query);
    if (!q) {
      // Sugerencias iniciales dinámicas: primero artículos publicados/en curso, luego hitos de todos los continentes
      const activeResearch = places.filter(
        (p) => p.status === 'Publicado' || p.status === 'En investigación',
      );
      const globalPicks = places.filter(
        (p) =>
          p.status === 'Pendiente' &&
          ['mediterraneo', 'nilo', 'himalaya', 'andes', 'sahara', 'gibraltar', 'pacifico'].includes(
            p.slug,
          ),
      );
      return [...activeResearch, ...globalPicks].slice(0, 7);
    }

    const scored = places
      .map((place) => {
        const nameNorm = normalizeQuery(place.name);
        const capNorm = place.capital ? normalizeQuery(place.capital) : '';
        const regNorm = normalizeQuery(place.region);
        const typeNorm = normalizeQuery(place.featureType);
        const aliases = SEARCH_ALIASES[place.slug] ?? [];

        let score = 0;
        if (nameNorm === q) score = 100;
        else if (aliases.some((a) => normalizeQuery(a) === q)) score = 92;
        else if (nameNorm.startsWith(q)) score = 80;
        else if (aliases.some((a) => normalizeQuery(a).startsWith(q))) score = 70;
        else if (nameNorm.includes(q)) score = 55;
        else if (capNorm && capNorm.startsWith(q)) score = 50;
        else if (aliases.some((a) => normalizeQuery(a).includes(q))) score = 45;
        else if (capNorm && capNorm.includes(q)) score = 35;
        else if (regNorm.includes(q) || typeNorm.includes(q)) score = 20;

        if (score > 0 && place.status === 'Publicado') score += 12;
        if (score > 0 && place.status === 'En investigación') score += 6;

        return { place, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name, 'es'))
      .slice(0, 9)
      .map((item) => item.place);

    return scored;
  }, [places, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleChoose = (place: SelectedPlace) => {
    setQuery(place.name);
    setOpen(false);
    onSelect(place);
  };

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, results.length - 1));

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, Math.max(0, results.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && results[safeActiveIndex]) {
      e.preventDefault();
      handleChoose(results[safeActiveIndex]);
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-sm">
      <div className="relative flex items-center">
        <Search
          className="w-4 h-4 text-ink-subtle absolute left-3 pointer-events-none"
          strokeWidth={1.75}
        />
        <input
          ref={inputRef}
          type="text"
          role="searchbox"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Buscar país, mar, isla, río, cordillera..."
          aria-label="Buscar lugar geográfico en el atlas"
          className="w-full h-10 pl-9 pr-9 text-sm bg-white/92 backdrop-blur-md rounded-full text-ink placeholder:text-ink-subtle shadow-sm focus:outline-none focus:ring-2 focus:ring-accent/25 transition-all"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setOpen(true);
            }}
            aria-label="Limpiar búsqueda"
            className="absolute right-2.5 p-0.5 text-ink-subtle hover:text-ink transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <kbd
            aria-hidden="true"
            className="hidden sm:inline-flex items-center justify-center absolute right-3 px-1.5 py-0.5 text-[10px] font-sans text-ink-subtle bg-paper-soft rounded"
          >
            /
          </kbd>
        )}
      </div>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-2 bg-white/98 backdrop-blur-md rounded-2xl shadow-xl overflow-hidden z-40 animate-panel-in"
        >
          {!query && (
            <div className="px-4 py-2 text-[11px] uppercase tracking-wider text-ink-subtle bg-paper-soft/70">
              Lugares destacados del atlas
            </div>
          )}

          {results.length === 0 ? (
            <div className="px-4 py-4 text-xs text-ink-muted">
              No se encontraron lugares que coincidan con «{query}».
            </div>
          ) : (
            <ul className="max-h-72 overflow-y-auto py-1">
              {results.map((place, idx) => (
                <li key={`${place.category}-${place.id}`}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={idx === safeActiveIndex}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleChoose(place)}
                    className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                      idx === safeActiveIndex ? 'bg-paper-soft' : 'bg-white hover:bg-paper-soft'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {place.iso2 ? (
                        <img
                          src={withBase(`/flags/${place.iso2.toLowerCase()}.svg`, baseUrl)}
                          alt=""
                          width={20}
                          height={15}
                          loading="lazy"
                          className="orbis-flag h-3.5 w-auto"
                        />
                      ) : (
                        <span className="w-4 h-3 rounded-[2px] bg-paper-warm border border-rule-strong inline-block shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink truncate">
                          {place.name}
                        </p>
                        <p className="text-[11px] text-ink-subtle truncate">
                          {place.featureType} · {place.region}
                          {place.capital ? ` · Capital: ${place.capital}` : ''}
                        </p>
                      </div>
                    </div>

                    {place.status === 'Publicado' && (
                      <span className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded bg-published-soft text-published border border-published/20">
                        Publicado
                      </span>
                    )}
                    {place.status === 'En investigación' && (
                      <span className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded bg-progress-soft text-progress border border-progress/20">
                        En curso
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
