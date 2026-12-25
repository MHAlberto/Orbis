import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

interface ImageDims {
  width: number;
  height: number;
}

const g = globalThis as typeof globalThis & { __orbisImgDims?: Map<string, ImageDims | null> };
if (!g.__orbisImgDims) {
  g.__orbisImgDims = new Map();
}
const cache = g.__orbisImgDims;

/**
 * Lee dimensiones naturales de una imagen en `public/` durante el build de Astro
 * para emitir `width` y `height` explícitos y eliminar CLS (Cumulative Layout Shift).
 */
export async function getPublicImageDims(publicPath: string): Promise<ImageDims | null> {
  if (!publicPath.startsWith('/')) return null;
  if (cache.has(publicPath)) return cache.get(publicPath) ?? null;

  const fullPath = path.join(process.cwd(), 'public', publicPath.replace(/^\/+/, ''));
  if (!fs.existsSync(fullPath)) {
    cache.set(publicPath, null);
    return null;
  }

  try {
    const meta = await sharp(fullPath).metadata();
    if (meta.width && meta.height) {
      const dims = { width: meta.width, height: meta.height };
      cache.set(publicPath, dims);
      return dims;
    }
  } catch {
    // SVG u otro formato no soportado por sharp
  }
  cache.set(publicPath, null);
  return null;
}
