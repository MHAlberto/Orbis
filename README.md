# Orbis

**Atlas geográfico e histórico interactivo orientado al aprendizaje y la investigación personal.**

[![Despliegue en GitHub Pages](https://github.com/MHAlberto/Orbis/actions/workflows/deploy.yml/badge.svg)](https://github.com/MHAlberto/Orbis/actions/workflows/deploy.yml)
![Astro](https://img.shields.io/badge/Astro-5-BC52EE?style=flat&logo=astro&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?style=flat&logo=react&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat&logo=tailwindcss&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js_%2B_Globe.gl-3D-111111?style=flat&logo=threedotjs&logoColor=white)

🌐 **Sitio en vivo:** [https://mhalberto.github.io/Orbis/](https://mhalberto.github.io/Orbis/)
📖 **Biblioteca de investigaciones:** [https://mhalberto.github.io/Orbis/biblioteca/](https://mhalberto.github.io/Orbis/biblioteca/)
🇯🇲 **Artículo de ejemplo (Jamaica):** [https://mhalberto.github.io/Orbis/paises/jamaica/](https://mhalberto.github.io/Orbis/paises/jamaica/)

---

## Descripción

**Orbis** es una aplicación web estática de estética minimalista y académica concebida como cuaderno vivo de geografía e historia universal. Permite explorar el planeta en un globo terráqueo interactivo en tres dimensiones, consultar fronteras internacionales y accidentes geográficos con etiquetas progresivas en español, y leer monografías históricas estructuradas sin depender de servidores externos, bases de datos ni claves de API.

## Tecnologías y lenguajes

| Capa | Tecnología / Lenguaje | Función en Orbis |
| --- | --- | --- |
| **Framework estático** | **Astro.js** (`.astro`) | Generación estática, Astro Content Collections, enrutado por categorías y carga selectiva de islas interactivas. |
| **Lenguaje principal** | **TypeScript** (`.ts`, `.tsx`) | Tipado estricto de datos geográficos, catálogo de artículos, controles del globo y filtros de biblioteca. |
| **Interfaz interactiva** | **React** | Componentes del lado del cliente para el globo 3D, el mapa 2D, el buscador geográfico y la biblioteca filtrable. |
| **Estilos y tipografía** | **Tailwind CSS** + **Lora** / **Inter** | Estética editorial minimalista sobre fondo blanco con tipografía autoalojada (`@fontsource/lora`, `@fontsource/inter`). |
| **Cartografía 3D y 2D** | **Three.js**, **Globe.gl** y **d3-geo** | Globo terráqueo interactivo WebGL, vista 2D alternativa equirectangular y mapas vectoriales SVG dentro de los artículos. |
| **Datos geográficos** | **GeoJSON** (Natural Earth) | Polígonos locales a escalas `1:110M` y `1:50M` (carga diferida por nivel de zoom) y catálogo en español de accidentes geográficos. |
| **Contenido editorial** | **MDX / Markdown** | Artículos históricos y geográficos con componentes propios de mapas, líneas del tiempo, figuras, tablas y enlaces internos. |
| **Despliegue continuo** | **GitHub Actions** + **GitHub Pages** | Compilación y publicación automática y gratuita en cada `push` a `main`. |

## Funcionalidades principales

- **Globo terráqueo interactivo en 3D:** rotación libre, zoom fluido, visualización de fronteras internacionales y alternancia entre **vista política** y **vista física**.
- **Etiquetas progresivas en español por nivel de zoom:** continentes, océanos, países, capitales, mares, islas, archipiélagos, estrechos, golfos, penínsulas, ríos, lagos, cordilleras, desiertos y canales con control de colisión.
- **Simplificación de polígonos y carga diferida:** carga inicial ligera (`1:110M`, ~209 KB) y actualización automática a mayor resolución (`1:50M`) al acercar la cámara.
- **Vista alternativa en 2D:** mapa interactivo en SVG/proyección equirectangular activado automáticamente si WebGL no está disponible y también seleccionable de forma manual.
- **Selección de lugares:** al elegir un país o accidente geográfico (o buscarlo en el buscador superior), la cámara se centra sobre su ubicación, resalta su territorio y despliega su bandera, capital, región, coordenadas y enlace **«Leer artículo»** (o **«Pendiente de investigación»**).
- **Sistema modular de artículos:** rutas individuales por tipo (`/paises/jamaica/`, `/paises/mexico/`, `/mares/caribe/`, `/islas/creta/`) con mapas locales generados en tiempo de compilación, líneas del tiempo, tablas y bibliografía contrastada.
- **Biblioteca de investigaciones:** buscador y filtros por continente, país, región, tipo de accidente geográfico, tema histórico y estado (`Pendiente`, `En investigación`, `Publicado`). Los lugares investigados se distinguen visualmente sobre el globo.

## Estructura del proyecto

```text
Orbis/
├── .github/workflows/
│   └── deploy.yml                  # Despliegue automático a GitHub Pages
├── public/
│   ├── data/                       # GeoJSON locales (110m, 50m) e índice de países
│   └── textures/                   # Textura física y mapa de relieve locales
├── scripts/
│   └── prepare-geodata.mjs         # Regeneración de datos locales desde Natural Earth
└── src/
    ├── components/
    │   ├── atlas/                  # Globe3DView, Map2DFallback, SearchBar, PlacePanel
    │   ├── library/                # LibraryExplorer (buscador y 6 filtros)
    │   └── mdx/                    # ArticleMap, Timeline, Figure, PlaceLink
    ├── content/articulos/          # Artículos MDX organizados por categoría
    │   ├── paises/                 # p. ej. jamaica.mdx, mexico.mdx
    │   ├── mares/                  # p. ej. caribe.mdx
    │   └── islas/                  # p. ej. creta.mdx
    ├── data/                       # Catálogo de accidentes geográficos en español
    ├── layouts/                    # Diseño base minimalista
    ├── lib/                        # Utilidades de rutas, catálogo y WebGL
    ├── pages/                      # /, /biblioteca/ y /[categoria]/[slug]/
    └── types/                      # Definiciones TypeScript
```

## Desarrollo local

```bash
# 1. Instalar dependencias
npm install

# 2. Iniciar servidor de desarrollo
npm run dev

# 3. Verificar tipos y generar compilación estática
npm run build

# 4. Previsualizar compilación de producción
npm run preview
```

Para actualizar los archivos GeoJSON y texturas locales desde Natural Earth:

```bash
npm run prepare-data
```

## Cómo añadir nuevos lugares y artículos

La arquitectura es completamente extensible sin modificar los componentes del globo ni de la biblioteca:

1. Crea un archivo `.mdx` en `src/content/articulos/<categoria>/<slug>.mdx` (por ejemplo, `src/content/articulos/paises/peru.mdx` o `src/content/articulos/rios/nilo.mdx`).
2. Define el frontmatter conforme al esquema de `src/content.config.ts` (`title`, `category`, `status`, `featureType`, `continent`, `region`, `coordinates`, `summary`, `historicalThemes`, etc.).
3. Compila o sube los cambios a `main`: la página `/<categoria>/<slug>/`, el registro en la **Biblioteca** y el indicador visual en el **Globo** se actualizarán automáticamente.

## Fuentes cartográficas y licencias

- **Cartografía base y relieve:** [Natural Earth](https://www.naturalearthdata.com/) (dominio público).
- **Banderas vectoriales:** [`flag-icons`](https://github.com/lipis/flag-icons) (licencia MIT).
- **Tipografías autoalojadas:** [Lora](https://fonts.google.com/specimen/Lora) e [Inter](https://fonts.google.com/specimen/Inter) vía Fontsource (SIL Open Font License 1.1).

## Contribuidores

Gracias a quienes impulsan y mantienen este atlas:

<table>
  <tr>
    <td align="center">
      <a href="https://github.com/MHAlberto">
        <img src="https://avatars.githubusercontent.com/u/178853318?v=4&s=96" width="80" height="80" alt="M.H. Alberto" /><br />
        <sub><b>M.H. Alberto</b></sub>
      </a><br />
      <sub><code>@MHAlberto</code> · Creador y mantenedor</sub>
    </td>
  </tr>
</table>

¿Deseas proponer una mejora cartográfica o contribuir con una investigación documentada y con bibliografía verificable? Puedes abrir un *issue* o enviar un *pull request* añadiendo un archivo MDX en `src/content/articulos/`.
