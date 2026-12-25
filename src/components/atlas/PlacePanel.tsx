import React from 'react';
import { ArrowRight, BookOpen, Clock, Compass, X } from 'lucide-react';
import type { SelectedPlace } from '@/types/atlas';
import { formatCoords, formatPopulation } from '@/lib/atlas-utils';
import { withBase } from '@/lib/paths';

interface PlacePanelProps {
  place: SelectedPlace | null;
  baseUrl: string;
  onClose: () => void;
}

export const PlacePanel: React.FC<PlacePanelProps> = ({ place, baseUrl, onClose }) => {
  if (!place) return null;

  const popText = formatPopulation(place.pop);
  const fullArticleHref = place.articleUrl ? withBase(place.articleUrl, baseUrl) : null;

  const statusBadge = {
    Publicado: 'bg-published-soft text-published border-published/25',
    'En investigación': 'bg-progress-soft text-progress border-progress/25',
    Pendiente: 'bg-paper-warm text-ink-muted border-rule-strong',
  }[place.status];

  return (
    <aside
      aria-label={`Información sobre ${place.name}`}
      className="fixed md:absolute z-30 bottom-0 left-0 right-0 md:bottom-auto md:left-auto md:top-4 md:right-4 md:w-88 bg-white/98 backdrop-blur-sm border-t md:border border-rule-strong md:rounded-md shadow-lg animate-panel-in max-h-[72dvh] md:max-h-[calc(100%-2rem)] overflow-y-auto"
    >
      <div className="p-5">
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[11px] uppercase tracking-wider text-ink-subtle font-medium">
                {place.featureType}
              </span>
              <span className="text-rule-strong">·</span>
              <span
                className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border ${statusBadge}`}
              >
                {place.status}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {place.iso2 && (
                <span
                  className={`fi fi-${place.iso2.toLowerCase()} orbis-flag text-2xl`}
                  role="img"
                  aria-label={`Bandera de ${place.name}`}
                />
              )}
              <h2 className="font-serif text-2xl font-semibold text-ink leading-tight">
                {place.name}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de información"
            className="p-1.5 -mr-1.5 -mt-1 rounded text-ink-subtle hover:text-ink hover:bg-paper-soft transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Datos geográficos básicos */}
        <dl className="mt-4 pt-4 border-t border-rule grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
          {place.capital && (
            <div>
              <dt className="text-ink-subtle uppercase tracking-wider text-[10px]">Capital</dt>
              <dd className="text-ink font-medium mt-0.5">{place.capital}</dd>
            </div>
          )}

          <div>
            <dt className="text-ink-subtle uppercase tracking-wider text-[10px]">Región</dt>
            <dd className="text-ink font-medium mt-0.5">{place.region}</dd>
          </div>

          <div>
            <dt className="text-ink-subtle uppercase tracking-wider text-[10px]">Continente</dt>
            <dd className="text-ink font-medium mt-0.5">{place.continent}</dd>
          </div>

          {place.country && place.featureType !== 'País' && (
            <div>
              <dt className="text-ink-subtle uppercase tracking-wider text-[10px]">País</dt>
              <dd className="text-ink font-medium mt-0.5">{place.country}</dd>
            </div>
          )}

          {popText && (
            <div>
              <dt className="text-ink-subtle uppercase tracking-wider text-[10px]">
                Población est.
              </dt>
              <dd className="text-ink font-medium mt-0.5">{popText}</dd>
            </div>
          )}

          {place.elevationOrMetric && (
            <div>
              <dt className="text-ink-subtle uppercase tracking-wider text-[10px]">Referencia</dt>
              <dd className="text-ink font-medium mt-0.5">{place.elevationOrMetric}</dd>
            </div>
          )}

          <div className="col-span-2">
            <dt className="text-ink-subtle uppercase tracking-wider text-[10px] flex items-center gap-1">
              <Compass className="w-3 h-3" /> Coordenadas
            </dt>
            <dd className="text-ink-muted font-mono text-[11px] mt-0.5">
              {formatCoords(place.lat, place.lng)}
            </dd>
          </div>
        </dl>

        {/* Breve reseña */}
        {place.summary && (
          <p className="mt-4 pt-4 border-t border-rule font-serif text-sm text-ink-muted leading-relaxed">
            {place.summary}
          </p>
        )}

        {/* Acción principal según estado de investigación */}
        <div className="mt-5 pt-4 border-t border-rule">
          {place.status === 'Publicado' && fullArticleHref ? (
            <a
              href={fullArticleHref}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md bg-accent text-white hover:bg-[#152c42] transition-colors"
            >
              <BookOpen className="w-4 h-4" />
              <span>Leer artículo</span>
              <ArrowRight className="w-4 h-4 ml-0.5" />
            </a>
          ) : place.status === 'En investigación' && fullArticleHref ? (
            <div className="space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-progress bg-progress-soft border border-progress/20 rounded-md px-3 py-2.5">
                <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  Investigación en curso. Puedes consultar las notas preliminares y el esquema de estudio.
                </span>
              </div>
              <a
                href={fullArticleHref}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-md border border-accent text-accent hover:bg-accent-soft transition-colors"
              >
                <BookOpen className="w-4 h-4" />
                <span>Leer artículo</span>
              </a>
            </div>
          ) : (
            <div className="rounded-md bg-paper-soft border border-rule px-3.5 py-3 text-center">
              <p className="text-xs font-medium text-ink-muted">Pendiente de investigación</p>
              <p className="text-[11px] text-ink-subtle mt-1 leading-relaxed">
                Este lugar aún no cuenta con un artículo publicado en el archivo de Orbis.
              </p>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
