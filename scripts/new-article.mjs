/**
 * Generador CLI local de plantillas de artículos MDX para Orbis.
 *
 * Uso:
 *   npm run nuevo-articulo -- japon
 *   npm run nuevo-articulo -- "Costa Rica"
 *   npm run nuevo-articulo -- nilo rios
 *
 * Lee automáticamente coordenadas, ISO2/ISO3, capital, región y continente desde
 * `public/data/countries-atlas.geojson`, crea el archivo MDX con la estructura
 * editorial base y prepara `public/images/<slug>/`.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function normalize(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function slugify(str) {
  return normalize(str)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

async function main() {
  const rawQuery = process.argv[2];
  const explicitCategory = process.argv[3];

  if (!rawQuery) {
    console.log('Uso: npm run nuevo-articulo -- <pais-o-slug> [categoria]');
    console.log('Ejemplo: npm run nuevo-articulo -- japon');
    process.exit(1);
  }

  const geoPath = path.join(ROOT, 'public', 'data', 'countries-atlas.geojson');
  const atlasGeo = JSON.parse(await fs.readFile(geoPath, 'utf8'));
  const normQ = normalize(rawQuery);
  const slugQ = slugify(rawQuery);

  const match = atlasGeo.features
    .map((f) => f.properties)
    .find(
      (p) =>
        p.slug === slugQ ||
        normalize(p.name) === normQ ||
        normalize(p.nameEn) === normQ ||
        p.iso3?.toLowerCase() === normQ ||
        p.iso2?.toLowerCase() === normQ,
    );

  const CATEGORY_TO_FEATURE = {
    continentes: 'Continente',
    paises: 'País',
    capitales: 'Capital',
    oceanos: 'Océano',
    mares: 'Mar',
    islas: 'Isla',
    archipielagos: 'Archipiélago',
    estrechos: 'Estrecho',
    golfos: 'Golfo',
    peninsulas: 'Península',
    rios: 'Río',
    lagos: 'Lago',
    cordilleras: 'Cordillera',
    desiertos: 'Desierto',
    canales: 'Canal',
  };

  const category = explicitCategory || match?.category || 'paises';
  const slug = match?.slug || slugQ;
  const title = match?.name || rawQuery;
  const featureType =
    (explicitCategory ? CATEGORY_TO_FEATURE[explicitCategory] : undefined) ||
    match?.featureType ||
    CATEGORY_TO_FEATURE[category] ||
    'País';
  const continent = match?.continent || 'América';
  const region = match?.region || continent;
  const capital = match?.capital || '';
  const iso2 = match?.iso2 || '';
  const iso3 = match?.iso3 || '';
  const lat = match?.lat ?? 0;
  const lng = match?.lng ?? 0;
  const today = new Date().toISOString().slice(0, 10);

  const targetDir = path.join(ROOT, 'src', 'content', 'articulos', category);
  const targetFile = path.join(targetDir, `${slug}.mdx`);
  const imagesDir = path.join(ROOT, 'public', 'images', slug);

  try {
    await fs.access(targetFile);
    console.error(`Ya existe un artículo en ${path.relative(ROOT, targetFile)}.`);
    process.exit(1);
  } catch {
    // No existe todavía; continuar
  }

  await fs.mkdir(targetDir, { recursive: true });
  await fs.mkdir(imagesDir, { recursive: true });

  const frontmatter = [
    '---',
    `title: "${title}"`,
    `subtitle: "Geografía, historia, poder e identidad"`,
    `category: "${category}"`,
    `status: "En investigación"`,
    `featureType: "${featureType}"`,
    `continent: "${continent}"`,
    `region: "${region}"`,
    category === 'paises' ? `country: "${title}"` : null,
    iso2 ? `iso2: "${iso2}"` : null,
    iso3 ? `iso3: "${iso3}"` : null,
    capital ? `capital: "${capital}"` : null,
    'coordinates:',
    `  lat: ${lat}`,
    `  lng: ${lng}`,
    `summary: "Monografía en elaboración sobre la geografía física, la historia y la configuración contemporánea de ${title}."`,
    'historicalThemes:',
    `  - "${region}"`,
    `updatedAt: "${today}"`,
    'relatedPlaces: []',
    '---',
  ]
    .filter(Boolean)
    .join('\n');

  const body = `
import KeyMetrics from '@/components/mdx/KeyMetrics.astro';
import ArticleMap from '@/components/mdx/ArticleMap.astro';
import EditorialTimeline from '@/components/mdx/EditorialTimeline.astro';
import BibliographyList from '@/components/mdx/BibliographyList.astro';

## 1. Introducción

Redacta aquí la introducción de **${title}**.

<KeyMetrics
  items={[
    { label: 'Capital', value: '${capital || 'Por definir'}', color: '#1d3b58', icon: 'globe' },
    { label: 'Región', value: '${region}', color: '#1f6b43', icon: 'mountain' },
  ]}
/>

## 2. Geografía física

<ArticleMap
  title="Localización geográfica de ${title}"
  caption="Emplazamiento regional de ${title} en ${region}."
  ${iso3 ? `highlightIso3="${iso3}"` : ''}
  center={[${lng}, ${lat}]}
  scale={1600}
  markers={[
    ${capital ? `{ name: '${capital}', lat: ${lat}, lng: ${lng}, kind: 'capital' },` : ''}
  ]}
/>

## 3. Geografía humana

## 4. Historia del territorio

<EditorialTimeline
  title="Cronología esencial de ${title}"
  events={[
    {
      period: 'Año',
      era: 'Época',
      color: '#1d3b58',
      title: 'Hito histórico verificado',
      context: 'Contexto breve documentado.',
      impact: 'Consecuencia principal verificada.',
    },
  ]}
/>

## 5. Organización política

## 6. Economía

## 7. Cultura e identidad

## 8. Relaciones internacionales

## 9. Bibliografía y fuentes

<BibliographyList
  groups={[
    {
      category: 'Fuentes institucionales y estadísticas',
      items: [
        { author: 'Fuente verificada', year: '${today.slice(0, 4)}', title: 'Referencia documental' },
      ],
    },
  ]}
/>
`;

  await fs.writeFile(targetFile, frontmatter + '\n' + body, 'utf8');
  console.log(`Artículo creado: ${path.relative(ROOT, targetFile)}`);
  console.log(`Carpeta de imágenes lista: ${path.relative(ROOT, imagesDir)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
