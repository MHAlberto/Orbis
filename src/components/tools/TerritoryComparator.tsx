import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Compass, Ruler } from 'lucide-react';
import { haversineKm } from '@/lib/atlas-utils';
import { withBase } from '@/lib/paths';

export interface ComparableTerritory {
  slug: string;
  category: string;
  url: string;
  title: string;
  officialName?: string;
  status: string;
  featureType: string;
  continent: string;
  region: string;
  iso2?: string;
  capital?: string;
  areaKm2?: number;
  population?: string;
  languages?: string;
  currency?: string;
  government?: string;
  independence?: string;
  lat: number;
  lng: number;
  historicalThemes: string[];
}

interface TerritoryComparatorProps {
  territories: ComparableTerritory[];
  baseUrl: string;
}

export const TerritoryComparator: React.FC<TerritoryComparatorProps> = ({
  territories,
  baseUrl,
}) => {
  const defaultA = territories[0]?.slug ?? '';
  const defaultB = territories[1]?.slug ?? territories[0]?.slug ?? '';

  const [slugA, setSlugA] = useState(defaultA);
  const [slugB, setSlugB] = useState(defaultB);
  const [slugC, setSlugC] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const a = params.get('a');
    const b = params.get('b');
    const c = params.get('c');
    if (a && territories.some((t) => t.slug === a)) setSlugA(a);
    if (b && territories.some((t) => t.slug === b)) setSlugB(b);
    if (c && territories.some((t) => t.slug === c)) setSlugC(c);
    setReady(true);
  }, [territories]);

  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams();
    if (slugA) params.set('a', slugA);
    if (slugB) params.set('b', slugB);
    if (slugC) params.set('c', slugC);
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
  }, [ready, slugA, slugB, slugC]);

  const selected = useMemo(() => {
    const slugs = [slugA, slugB, slugC].filter(Boolean);
    const unique = Array.from(new Set(slugs));
    return unique
      .map((s) => territories.find((t) => t.slug === s))
      .filter((t): t is ComparableTerritory => Boolean(t));
  }, [territories, slugA, slugB, slugC]);

  const maxArea = useMemo(
    () => Math.max(...selected.map((s) => s.areaKm2 ?? 0), 1),
    [selected],
  );

  const pairDistances = useMemo(() => {
    const out: { label: string; km: number; nm: number }[] = [];
    for (let i = 0; i < selected.length; i++) {
      for (let j = i + 1; j < selected.length; j++) {
        const km = Math.round(
          haversineKm(selected[i].lat, selected[i].lng, selected[j].lat, selected[j].lng),
        );
        out.push({
          label: `${selected[i].title} ↔ ${selected[j].title}`,
          km,
          nm: Math.round(km / 1.852),
        });
      }
    }
    return out;
  }, [selected]);

  const sharedThemes = useMemo(() => {
    if (selected.length < 2) return [];
    const first = new Set(selected[0].historicalThemes);
    return Array.from(first).filter((t) => selected.every((s) => s.historicalThemes.includes(t)));
  }, [selected]);

  const rows: { label: string; get: (t: ComparableTerritory) => string }[] = [
    { label: 'Nombre oficial', get: (t) => t.officialName || t.title },
    { label: 'Estado en Orbis', get: (t) => t.status },
    { label: 'Región', get: (t) => `${t.region} (${t.continent})` },
    { label: 'Capital', get: (t) => t.capital || '—' },
    {
      label: 'Superficie',
      get: (t) => (t.areaKm2 ? `${t.areaKm2.toLocaleString('es-ES')} km²` : '—'),
    },
    { label: 'Población', get: (t) => t.population || '—' },
    { label: 'Idioma(s)', get: (t) => t.languages || '—' },
    { label: 'Moneda', get: (t) => t.currency || '—' },
    { label: 'Forma de gobierno', get: (t) => t.government || '—' },
    { label: 'Independencia', get: (t) => t.independence || '—' },
  ];

  return (
    <div className="space-y-10">
      {/* Selectores de territorios */}
      <section aria-label="Elegir territorios a comparar" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Territorio A', value: slugA, onChange: setSlugA, allowEmpty: false },
          { label: 'Territorio B', value: slugB, onChange: setSlugB, allowEmpty: false },
          { label: 'Territorio C (opcional)', value: slugC, onChange: setSlugC, allowEmpty: true },
        ].map((slot) => (
          <label key={slot.label} className="block">
            <span className="block text-[11px] uppercase tracking-wider text-ink-subtle font-medium mb-1.5">
              {slot.label}
            </span>
            <select
              value={slot.value}
              onChange={(e) => slot.onChange(e.target.value)}
              className="w-full h-11 px-4 text-sm bg-paper-soft rounded-xl text-ink focus:outline-none focus:ring-2 focus:ring-accent/25"
            >
              {slot.allowEmpty && <option value="">— Ninguno —</option>}
              {territories.map((t) => (
                <option key={t.slug} value={t.slug}>
                  {t.title} ({t.status})
                </option>
              ))}
            </select>
          </label>
        ))}
      </section>

      {/* Distancias ortodrómicas y ejes compartidos */}
      {pairDistances.length > 0 && (
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-paper-soft/80 px-5 py-4 space-y-2">
            <p className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-accent font-semibold">
              <Ruler className="w-3.5 h-3.5" />
              <span>Distancia ortodrómica (gran círculo)</span>
            </p>
            <div className="space-y-1.5 text-sm">
              {pairDistances.map((d) => (
                <p key={d.label} className="text-ink">
                  <span className="font-medium">{d.label}:</span>{' '}
                  <strong className="font-serif text-base text-accent">
                    {d.km.toLocaleString('es-ES')} km
                  </strong>{' '}
                  <span className="text-xs text-ink-subtle">({d.nm.toLocaleString('es-ES')} mn)</span>
                </p>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-paper-soft/80 px-5 py-4 space-y-2">
            <p className="text-[11px] uppercase tracking-wider text-published font-semibold">
              Ejes históricos compartidos
            </p>
            {sharedThemes.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {sharedThemes.map((t) => (
                  <a
                    key={t}
                    href={withBase(`/biblioteca/?tema=${encodeURIComponent(t)}`, baseUrl)}
                    className="px-2.5 py-0.5 text-xs rounded-full bg-published-soft text-published font-medium hover:opacity-85 transition-opacity"
                  >
                    {t}
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-ink-muted">
                Sin ejes temáticos idénticos registrados entre los territorios seleccionados.
              </p>
            )}
          </div>
        </section>
      )}

      {/* Comparativa proporcional de superficie */}
      {selected.some((s) => s.areaKm2) && (
        <section className="space-y-3">
          <p className="text-[11px] uppercase tracking-wider text-ink-subtle font-semibold">
            Escala territorial comparada (km²)
          </p>
          <div className="space-y-2.5">
            {selected.map((t, idx) => {
              const area = t.areaKm2 ?? 0;
              const pct = area > 0 ? Math.max(3, (area / maxArea) * 100) : 0;
              const colors = ['#1d3b58', '#1f6b43', '#9a6714'];
              return (
                <div key={t.slug} className="grid grid-cols-[120px_1fr_auto] items-center gap-3">
                  <span className="text-xs font-medium text-ink truncate">{t.title}</span>
                  <div className="h-3 rounded-full bg-paper-warm overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: colors[idx % colors.length] }}
                    />
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-ink">
                    {area > 0 ? `${area.toLocaleString('es-ES')} km²` : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Tabla comparativa completa */}
      <section className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 font-sans text-xs sm:text-[13px] leading-relaxed">
          <thead>
            <tr>
              <th className="text-left font-semibold text-accent bg-accent-soft px-4 py-3 rounded-l-xl">
                Indicador
              </th>
              {selected.map((t, idx) => (
                <th
                  key={t.slug}
                  className={`text-left font-semibold text-ink bg-accent-soft px-4 py-3 ${
                    idx === selected.length - 1 ? 'rounded-r-xl' : ''
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {t.iso2 && (
                      <img
                        src={withBase(`/flags/${t.iso2.toLowerCase()}.svg`, baseUrl)}
                        alt=""
                        width={22}
                        height={16}
                        className="orbis-flag h-4 w-auto"
                      />
                    )}
                    <span className="font-serif text-base">{t.title}</span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, rIdx) => (
              <tr key={r.label} className={rIdx % 2 === 1 ? 'bg-paper-soft/75' : ''}>
                <td className="px-4 py-3 font-medium text-ink-subtle whitespace-nowrap">
                  {r.label}
                </td>
                {selected.map((t) => (
                  <td key={t.slug} className="px-4 py-3 text-ink align-top">
                    {r.get(t)}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td className="px-4 py-3 font-medium text-ink-subtle">Accesos</td>
              {selected.map((t) => (
                <td key={t.slug} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    {t.status !== 'Pendiente' && (
                      <a
                        href={withBase(t.url, baseUrl)}
                        className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                      >
                        <span>Leer artículo</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <a
                      href={withBase(`/?lugar=${encodeURIComponent(t.slug)}`, baseUrl)}
                      className="inline-flex items-center gap-1 text-ink-muted hover:text-ink"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Ver en mapa</span>
                    </a>
                  </div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
};
