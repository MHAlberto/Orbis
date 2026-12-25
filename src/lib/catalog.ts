import { getCollection, type CollectionEntry } from 'astro:content';
import type { ArticleSummary, AtlasCategorySlug } from '@/types/atlas';
import { articlePath } from './paths';

export type ArticleEntry = CollectionEntry<'articulos'>;

/**
 * Extrae el par (categoria, slug) a partir del ID de colección (p. ej. "paises/jamaica").
 */
export function parseArticleId(entry: ArticleEntry): {
  category: AtlasCategorySlug;
  slug: string;
} {
  const parts = entry.id.replace(/\.(md|mdx)$/i, '').split('/');
  const category = entry.data.category;
  const slug = entry.data.slugName || parts[parts.length - 1];
  return { category, slug };
}

/**
 * Devuelve un resumen serializable de todos los artículos registrados en Content Collections,
 * listo para pasar al globo interactivo o a la biblioteca sin duplicar lógica.
 */
export async function getAllArticleSummaries(): Promise<ArticleSummary[]> {
  const entries = await getCollection('articulos');

  const statusOrder: Record<ArticleSummary['status'], number> = {
    Publicado: 0,
    'En investigación': 1,
    Pendiente: 2,
  };

  return entries
    .map((entry) => {
      const { category, slug } = parseArticleId(entry);
      return {
        id: entry.id,
        slug,
        category,
        url: articlePath(category, slug),
        title: entry.data.title,
        subtitle: entry.data.subtitle,
        summary: entry.data.summary,
        status: entry.data.status,
        featureType: entry.data.featureType,
        continent: entry.data.continent,
        region: entry.data.region,
        country: entry.data.country ?? (entry.data.featureType === 'País' ? entry.data.title : undefined),
        iso2: entry.data.iso2,
        iso3: entry.data.iso3,
        capital: entry.data.capital,
        lat: entry.data.coordinates.lat,
        lng: entry.data.coordinates.lng,
        historicalThemes: entry.data.historicalThemes,
        relatedPlaces: entry.data.relatedPlaces,
        updatedAt: entry.data.updatedAt,
        areaKm2: entry.data.areaKm2,
        population: entry.data.population,
      };
    })
    .sort((a, b) => {
      const diff = statusOrder[a.status] - statusOrder[b.status];
      if (diff !== 0) return diff;
      return a.title.localeCompare(b.title, 'es');
    });
}
