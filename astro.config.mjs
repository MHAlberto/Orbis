import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';

/**
 * Resolución automática de `site` y `base` para GitHub Pages y desarrollo local.
 * - En GitHub Actions, `SITE_URL` y `BASE_PATH` pueden sobrescribirse explícitamente,
 *   o derivarse de `GITHUB_REPOSITORY` (p. ej. `usuario/Orbis` -> base `/Orbis/`).
 * - Si el repositorio es `<usuario>.github.io`, la base es `/`.
 * - En desarrollo local (`astro dev`), la base por defecto es `/`.
 */
function resolvePagesConfig() {
  const explicitSite = process.env.SITE_URL;
  const explicitBase = process.env.BASE_PATH;

  if (explicitSite || explicitBase) {
    return {
      site: explicitSite || 'https://example.github.io',
      base: explicitBase || '/',
    };
  }

  const ghRepo = process.env.GITHUB_REPOSITORY;
  if (ghRepo && process.env.GITHUB_ACTIONS === 'true') {
    const [owner, repo] = ghRepo.split('/');
    const isUserSite = repo?.toLowerCase() === `${owner?.toLowerCase()}.github.io`;
    return {
      site: `https://${owner}.github.io`,
      base: isUserSite ? '/' : `/${repo}/`,
    };
  }

  return {
    site: 'https://orbis.local',
    base: '/',
  };
}

const { site, base } = resolvePagesConfig();

export default defineConfig({
  site,
  base,
  output: 'static',
  trailingSlash: 'always',
  integrations: [react(), mdx()],
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      dedupe: ['three'],
    },
    optimizeDeps: {
      include: ['three', 'globe.gl', 'd3-geo'],
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three/')) return 'vendor-three';
            if (id.includes('node_modules/globe.gl/') || id.includes('node_modules/three-globe/')) {
              return 'vendor-globe';
            }
            if (id.includes('node_modules/d3-')) return 'vendor-d3';
          },
        },
      },
    },
  },
});
