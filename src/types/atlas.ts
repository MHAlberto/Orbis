export type ResearchStatus = 'Pendiente' | 'En investigación' | 'Publicado';

export type AtlasCategorySlug =
  | 'continentes'
  | 'paises'
  | 'capitales'
  | 'oceanos'
  | 'mares'
  | 'islas'
  | 'archipielagos'
  | 'estrechos'
  | 'golfos'
  | 'peninsulas'
  | 'rios'
  | 'lagos'
  | 'cordilleras'
  | 'desiertos'
  | 'canales';

export type GeographicFeatureType =
  | 'Continente'
  | 'País'
  | 'Capital'
  | 'Océano'
  | 'Mar'
  | 'Isla'
  | 'Archipiélago'
  | 'Estrecho'
  | 'Golfo'
  | 'Península'
  | 'Río'
  | 'Lago'
  | 'Cordillera'
  | 'Desierto'
  | 'Canal';

export interface GeographicFeature {
  id: string;
  slug: string;
  name: string;
  category: AtlasCategorySlug;
  featureType: GeographicFeatureType;
  continent: string;
  region: string;
  country?: string;
  iso2?: string;
  iso3?: string;
  capital?: string;
  lat: number;
  lng: number;
  /** Altitud máxima de cámara en el globo 3D donde aparece la etiqueta (ej. 3.5 = vista lejana) */
  maxAltitude: number;
  /** Altitud mínima de cámara donde sigue visible (0 = siempre al acercar) */
  minAltitude?: number;
  summary?: string;
  elevationOrMetric?: string;
}

export interface CountryGeoProperties {
  id: string;
  slug: string;
  iso2: string;
  iso3: string;
  name: string;
  nameEn: string;
  capital: string;
  continent: string;
  region: string;
  lat: number;
  lng: number;
  pop: number | null;
  labelRank: number;
  category: AtlasCategorySlug;
  featureType: GeographicFeatureType;
}

export interface CountryGeoFeature {
  type: 'Feature';
  properties: CountryGeoProperties;
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

export interface CountryGeoCollection {
  type: 'FeatureCollection';
  features: CountryGeoFeature[];
}

export interface RelatedPlaceRef {
  name: string;
  category: AtlasCategorySlug;
  slug: string;
  relation?: string;
}

export interface ArticleSummary {
  id: string;
  slug: string;
  category: AtlasCategorySlug;
  url: string;
  title: string;
  subtitle?: string;
  summary: string;
  status: ResearchStatus;
  featureType: GeographicFeatureType;
  continent: string;
  region: string;
  country?: string;
  iso2?: string;
  iso3?: string;
  capital?: string;
  lat: number;
  lng: number;
  historicalThemes: string[];
  relatedPlaces?: RelatedPlaceRef[];
  updatedAt?: string;
  areaKm2?: number;
  population?: string;
}

export interface HydrologyFeature {
  name: string;
  geometry: {
    type: 'LineString' | 'MultiLineString' | 'Polygon' | 'MultiPolygon';
    coordinates: unknown;
  };
}

export interface HydrologyDataset {
  rivers: HydrologyFeature[];
  lakes: HydrologyFeature[];
}

export interface ConnectionArc {
  id: string;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  label: string;
  kind: 'related' | 'measure';
}

export interface MeasurePoint {
  name: string;
  lat: number;
  lng: number;
}

export interface SelectedPlace {
  id: string;
  slug: string;
  name: string;
  category: AtlasCategorySlug;
  featureType: GeographicFeatureType;
  continent: string;
  region: string;
  country?: string;
  iso2?: string;
  iso3?: string;
  capital?: string;
  lat: number;
  lng: number;
  pop?: number | null;
  summary?: string;
  elevationOrMetric?: string;
  status: ResearchStatus;
  articleUrl?: string;
}
