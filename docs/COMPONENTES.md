# Guía de componentes reutilizables para artículos de Orbis

Todos los componentes viven en `src/components/mdx/` y funcionan en cualquier archivo `.mdx` bajo `src/content/articulos/<categoria>/<slug>.mdx` — países, mares, islas, ríos, cordilleras, desiertos, estrechos o regiones históricas. Solo importa el componente y pasa tus datos.

---

## 1. Indicadores y gráficos de datos

### `<KeyMetrics />` — Franja de KPIs con iconos y colores
```mdx
import KeyMetrics from '@/components/mdx/KeyMetrics.astro';

<KeyMetrics
  title="Datos clave"
  items={[
    { label: "Población", value: "126 mill.", detail: "Censo oficial", color: "#1f6b43", icon: "users" },
    { label: "Superficie", value: "1,96M km²", color: "#1d3b58", icon: "globe" },
    { label: "PIB nominal", value: "US$ 1,8B", color: "#b8861e", icon: "coins" },
  ]}
/>
```
Iconos disponibles: `users`, `globe`, `coins`, `heart`, `calendar`, `mountain`, `shield`, `award`.

### `<BarChart />` — Gráfico de barras horizontales
```mdx
import BarChart from '@/components/mdx/BarChart.astro';

<BarChart
  title="Principales regiones"
  subtitle="Población por entidad"
  unit=" %"
  source="Fuente oficial"
  items={[
    { label: "Región A", value: 42.5, color: "#1d3b58", note: "Nota opcional" },
    { label: "Región B", value: 28.1, color: "#1f6b43" },
  ]}
/>
```

### `<LineChart />` — Gráfico de líneas/área multiserie
```mdx
import LineChart from '@/components/mdx/LineChart.astro';

<LineChart
  title="Evolución histórica"
  labels={["2000", "2010", "2020", "2025"]}
  ySuffix=" %"
  minY={0}
  maxY={100}
  series={[
    { name: "Serie A", color: "#1d3b58", values: [40, 52, 61, 68] },
    { name: "Serie B", color: "#b8861e", values: [22, 28, 35, 31], dashed: true },
  ]}
/>
```

### `<DonutChart />` — Gráfico circular de anillo
```mdx
import DonutChart from '@/components/mdx/DonutChart.astro';

<DonutChart
  title="Distribución porcentual"
  centerValue="100 %"
  centerLabel="Total"
  segments={[
    { label: "Sector A", value: 65, displayValue: "65 %", color: "#1d3b58" },
    { label: "Sector B", value: 35, displayValue: "35 %", color: "#1f6b43" },
  ]}
/>
```

### `<StatSplit />` — Barra proporcional compacta 100 %
```mdx
import StatSplit from '@/components/mdx/StatSplit.astro';

<StatSplit
  title="Uso del suelo"
  segments={[
    { label: "Bosques", value: 48, color: "#1f6b43" },
    { label: "Agricultura", value: 22, color: "#b8861e" },
    { label: "Otros", value: 30, color: "#8c877d" },
  ]}
/>
```

### `<ComparisonTable />` — Tabla comparativa multicolor
```mdx
import ComparisonTable from '@/components/mdx/ComparisonTable.astro';

<ComparisonTable
  title="Comparación histórica"
  columns={[
    { label: "Periodo I", color: "#1d3b58" },
    { label: "Periodo II", color: "#1f6b43" },
  ]}
  rows={[
    { aspect: "Economía", values: ["Agraria", "Servicios y comercio"] },
    { aspect: "Gobierno", values: ["Colonial", "Parlamentario"] },
  ]}
/>
```

---

## 2. Cartografía y multimedia

### `<ArticleMap />` — Mapa vectorial SVG generado desde Natural Earth local
```mdx
import ArticleMap from '@/components/mdx/ArticleMap.astro';

<ArticleMap
  title="Ubicación regional"
  caption="Descripción cartográfica."
  highlightIso3="MEX"
  center={[-102.0, 23.5]}
  scale={1200}
  markers={[
    { name: "Ciudad de México", lat: 19.43, lng: -99.13, kind: "capital" },
  ]}
/>
```

### `<ElevationProfile />` — Perfil altitudinal SVG
```mdx
import ElevationProfile from '@/components/mdx/ElevationProfile.astro';

<ElevationProfile
  title="Perfil del relieve"
  maxElevationM={5636}
  color="#1f6b43"
  points={[
    { label: "Costa Pacífico", elevationM: 50, xPercent: 8 },
    { label: "Pico de Orizaba (5 636 m)", elevationM: 5636, xPercent: 72, highlight: true },
    { label: "Golfo", elevationM: 20, xPercent: 94 },
  ]}
/>
```

### `<EditorialImage />` y `<ImageGallery />` — Imágenes individuales y galerías
```mdx
import EditorialImage from '@/components/mdx/EditorialImage.astro';
import ImageGallery from '@/components/mdx/ImageGallery.astro';

<EditorialImage
  src="/images/ejemplo/foto.jpg"
  alt="Descripción"
  caption="Pie de imagen."
  credit="Autor, licencia."
/>

<ImageGallery
  title="Paisajes contrastantes"
  columns={2}
  items={[
    { src: "/images/a.jpg", alt: "Paisaje A", caption: "Región norte" },
    { src: "/images/b.jpg", alt: "Paisaje B", caption: "Región sur" },
  ]}
/>
```

---

## 3. Historia, diplomacia y narrativa

### `<EditorialTimeline />` — Línea del tiempo por épocas
```mdx
import EditorialTimeline from '@/components/mdx/EditorialTimeline.astro';

<EditorialTimeline
  title="Cronología"
  events={[
    { period: "1521", era: "Conquista", color: "#b8861e", title: "Hito histórico", context: "Contexto breve.", impact: "Consecuencia principal." },
  ]}
/>
```

### `<OrgBadgeGrid />` — Membresías y organismos con emblemas
Reutiliza los logos precargados en `public/images/orgs/` (`onu.png`, `omc.png`, `fmi.png`, `bm.png`, `unesco.png`, `commonwealth.png`, `isa.png`, `caricom.png`, `oea.png`, `celac.png`, `bid.png`, `otan.png`, `ue.png`, `ua.png`, `usa.png`).

### `<QuoteBlock />` — Cita de fuente primaria o histórica
```mdx
import QuoteBlock from '@/components/mdx/QuoteBlock.astro';

<QuoteBlock
  quote="Texto de la cita histórica."
  author="Autor"
  work="Obra o documento"
  year="1815"
/>
```

### `<AccordionList />` — Preguntas, glosarios o notas desplegables
```mdx
import AccordionList from '@/components/mdx/AccordionList.astro';

<AccordionList
  title="Glosario esencial"
  items={[
    { title: "Término A", tag: "Geografía", content: "Definición concisa." },
  ]}
/>
```

### `<SectionCallout />`, `<BibliographyList />` y `<PlaceLink />`
- `<SectionCallout title="..." tone="navy|emerald|amber|terracotta">...</SectionCallout>` — Nota editorial limpia sin cajas.
- `<BibliographyList groups={[...]} />` — Referencias bibliográficas estructuradas con sangría francesa.
- `<PlaceLink category="mares" slug="mediterraneo">Mar Mediterráneo</PlaceLink>` — Enlace interno al artículo o directamente al globo.
