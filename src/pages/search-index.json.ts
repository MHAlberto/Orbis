import type { APIRoute } from 'astro';
import { getCollection, render } from 'astro:content';
import { parseArticleId } from '@/lib/catalog';
import { articlePath } from '@/lib/paths';

export interface SearchSectionRecord {
  articleTitle: string;
  articleUrl: string;
  iso2?: string;
  status: string;
  sectionTitle: string;
  sectionSlug: string;
  text: string;
}

function cleanMdxText(raw: string): string {
  return raw
    .replace(/^import\s+.*$/gm, ' ')
    .replace(/<[A-Z][A-Za-z0-9]*[\s\S]*?\/>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_~>#|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const GET: APIRoute = async () => {
  const entries = await getCollection('articulos');
  const records: SearchSectionRecord[] = [];

  for (const entry of entries) {
    if (entry.data.status === 'Pendiente') continue;
    const { category, slug } = parseArticleId(entry);
    const url = articlePath(category, slug);
    const { headings } = await render(entry);
    const h2Map = new Map(
      headings.filter((h) => h.depth === 2).map((h) => [h.text.trim(), h.slug]),
    );

    const body = entry.body ?? '';
    const parts = body.split(/^##\s+/m);

    for (let i = 1; i < parts.length; i++) {
      const newlineIdx = parts[i].indexOf('\n');
      if (newlineIdx === -1) continue;
      const headingRaw = parts[i].slice(0, newlineIdx).trim();
      const contentRaw = parts[i].slice(newlineIdx + 1);
      const cleaned = cleanMdxText(contentRaw);
      if (cleaned.length < 30) continue;

      const sectionSlug =
        h2Map.get(headingRaw) ||
        headingRaw
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');

      records.push({
        articleTitle: entry.data.title,
        articleUrl: url,
        iso2: entry.data.iso2,
        status: entry.data.status,
        sectionTitle: headingRaw,
        sectionSlug,
        text: cleaned,
      });
    }
  }

  return new Response(JSON.stringify(records), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
