import type {
  ArticleSummary,
  CountryGeoProperties,
  GeographicFeature,
  ResearchStatus,
  SelectedPlace,
} from '@/types/atlas';

/** Normaliza cadenas en español para búsqueda insensible a tildes y mayúsculas */
export function normalizeQuery(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Distancia angular (en grados) sobre la esfera entre dos coordenadas */
export function angularDistanceDeg(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = Math.PI / 180;
  const p1 = lat1 * toRad;
  const p2 = lat2 * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const cosAngle =
    Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dLng);
  return Math.acos(Math.max(-1, Math.min(1, cosAngle))) * (180 / Math.PI);
}

/** Distancia ortodrómica (gran círculo) en kilómetros mediante fórmula de Haversine */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371.0088;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Paleta cartográfica discreta y académica para distinguir países en la vista política */
const POLITICAL_PALETTE = [
  '#f4f2eb',
  '#eceae0',
  '#f0ede4',
  '#e8e7df',
  '#f3efe6',
  '#eae8e1',
];

export function getPoliticalCountryFill(iso3: string): string {
  let hash = 0;
  for (let i = 0; i < iso3.length; i++) {
    hash = (hash * 31 + iso3.charCodeAt(i)) % 997;
  }
  return POLITICAL_PALETTE[Math.abs(hash) % POLITICAL_PALETTE.length];
}

export function findArticleForPlace(
  articles: ArticleSummary[],
  match: { slug?: string; iso3?: string; category?: string },
): ArticleSummary | undefined {
  if (match.iso3) {
    const byIso = articles.find(
      (a) => a.iso3 && a.iso3.toUpperCase() === match.iso3!.toUpperCase() && a.category === 'paises',
    );
    if (byIso) return byIso;
  }
  if (match.slug && match.category) {
    const byCatSlug = articles.find(
      (a) => a.category === match.category && a.slug === match.slug,
    );
    if (byCatSlug) return byCatSlug;
  }
  if (match.slug) {
    return articles.find((a) => a.slug === match.slug);
  }
  return undefined;
}

export function countryToSelectedPlace(
  props: CountryGeoProperties,
  articles: ArticleSummary[],
): SelectedPlace {
  const article = findArticleForPlace(articles, {
    slug: props.slug,
    iso3: props.iso3,
    category: props.category,
  });

  const status: ResearchStatus = article?.status ?? 'Pendiente';

  return {
    id: props.id,
    slug: props.slug,
    name: props.name,
    category: props.category,
    featureType: props.featureType,
    continent: props.continent,
    region: props.region,
    country: props.featureType === 'País' ? props.name : undefined,
    iso2: props.iso2 || article?.iso2,
    iso3: props.iso3 || article?.iso3,
    capital: article?.capital || props.capital || undefined,
    lat: article?.lat ?? props.lat,
    lng: article?.lng ?? props.lng,
    pop: props.pop,
    summary: article?.summary,
    status,
    articleUrl: article?.url,
  };
}

export function featureToSelectedPlace(
  feature: GeographicFeature,
  articles: ArticleSummary[],
): SelectedPlace {
  const article = findArticleForPlace(articles, {
    slug: feature.slug,
    category: feature.category,
  });

  const status: ResearchStatus = article?.status ?? 'Pendiente';

  return {
    id: feature.id,
    slug: feature.slug,
    name: feature.name,
    category: feature.category,
    featureType: feature.featureType,
    continent: feature.continent,
    region: feature.region,
    country: feature.country,
    iso2: feature.iso2 || article?.iso2,
    iso3: feature.iso3 || article?.iso3,
    capital: feature.capital,
    lat: feature.lat,
    lng: feature.lng,
    summary: article?.summary ?? feature.summary,
    elevationOrMetric: feature.elevationOrMetric,
    status,
    articleUrl: article?.url,
  };
}

export function formatPopulation(pop?: number | null): string | null {
  if (!pop || pop <= 0) return null;
  if (pop >= 1_000_000) {
    return `${(pop / 1_000_000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} mill. hab.`;
  }
  return `${pop.toLocaleString('es-ES')} hab.`;
}

export function formatCoords(lat: number, lng: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'O';
  return `${Math.abs(lat).toFixed(2)}° ${ns}, ${Math.abs(lng).toFixed(2)}° ${ew}`;
}

/** Calcula la altitud ideal de cámara en Globe.gl según el tipo de lugar */
export function getFocusAltitude(place: SelectedPlace): number {
  switch (place.featureType) {
    case 'Continente':
    case 'Océano':
      return 2.1;
    case 'Mar':
    case 'Desierto':
    case 'Cordillera':
    case 'Golfo':
    case 'Península':
      return 1.3;
    case 'Capital':
    case 'Estrecho':
    case 'Canal':
      return 0.72;
    case 'Isla':
      return 0.62;
    case 'País':
      // Países pequeños o insulares reciben mayor acercamiento
      if (place.pop && place.pop < 500_000) return 0.45;
      if (place.pop && place.pop < 8_000_000) return 0.72;
      return 1.15;
    default:
      return 1.0;
  }
}
