import type { APIRoute } from 'astro';
import { getAllArticleSummaries } from '@/lib/catalog';
import { withBase } from '@/lib/paths';

export const GET: APIRoute = async ({ site }) => {
  const origin = (site?.toString() || 'https://orbis.local').replace(/\/+$/, '');
  const articles = await getAllArticleSummaries();

  const paths = [
    withBase('/'),
    withBase('/biblioteca/'),
    withBase('/cronologia/'),
    withBase('/comparar/'),
    ...articles.map((a) => withBase(a.url)),
  ];

  const today = new Date().toISOString().slice(0, 10);
  const urlsXml = paths
    .map(
      (p) =>
        `  <url>\n    <loc>${origin}${p}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
