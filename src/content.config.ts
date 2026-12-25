import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const categoryEnum = z.enum([
  'continentes',
  'paises',
  'capitales',
  'oceanos',
  'mares',
  'islas',
  'archipielagos',
  'estrechos',
  'golfos',
  'peninsulas',
  'rios',
  'lagos',
  'cordilleras',
  'desiertos',
  'canales',
]);

const featureTypeEnum = z.enum([
  'Continente',
  'País',
  'Capital',
  'Océano',
  'Mar',
  'Isla',
  'Archipiélago',
  'Estrecho',
  'Golfo',
  'Península',
  'Río',
  'Lago',
  'Cordillera',
  'Desierto',
  'Canal',
]);

const statusEnum = z.enum(['Pendiente', 'En investigación', 'Publicado']);

const articulos = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/articulos' }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string().optional(),
    category: categoryEnum,
    slugName: z.string().optional(),
    status: statusEnum.default('Pendiente'),
    featureType: featureTypeEnum,
    continent: z.string(),
    region: z.string(),
    country: z.string().optional(),
    iso2: z.string().length(2).optional(),
    iso3: z.string().length(3).optional(),
    capital: z.string().optional(),
    officialName: z.string().optional(),
    coordinates: z.object({
      lat: z.number(),
      lng: z.number(),
    }),
    areaKm2: z.number().optional(),
    population: z.string().optional(),
    languages: z.string().optional(),
    currency: z.string().optional(),
    independence: z.string().optional(),
    government: z.string().optional(),
    summary: z.string(),
    historicalThemes: z.array(z.string()).default([]),
    updatedAt: z.string().optional(),
    relatedPlaces: z
      .array(
        z.object({
          name: z.string(),
          category: categoryEnum,
          slug: z.string(),
          relation: z.string().optional(),
        }),
      )
      .default([]),
  }),
});

export const collections = { articulos };
