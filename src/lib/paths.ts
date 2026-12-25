/**
 * Utilidades para resolver rutas de forma segura con `import.meta.env.BASE_URL`,
 * garantizando compatibilidad tanto en `/` (local) como en `/<repo>/` (GitHub Pages).
 */
export function withBase(path: string, baseUrl: string = import.meta.env.BASE_URL): string {
  if (!path) return baseUrl;
  if (/^https?:\/\//i.test(path) || path.startsWith('#') || path.startsWith('mailto:')) {
    return path;
  }
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const normalizedPath = path.startsWith('/') ? path.slice(1) : path;
  return `${normalizedBase}${normalizedPath}`;
}

export function articlePath(category: string, slug: string): string {
  return `/${category}/${slug}/`;
}
