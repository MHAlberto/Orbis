/**
 * Optimiza imágenes de artículos y texturas terrestres de Orbis a WebP con sharp,
 * reduciendo drásticamente el peso de transferencia sin pérdida visual apreciable.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

async function convertDirToWebp(relDir, maxWidth, quality) {
  const dir = path.join(ROOT, relDir);
  const entries = await fs.readdir(dir, { withFileTypes: true });
  let beforeBytes = 0;
  let afterBytes = 0;
  const converted = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!['.jpg', '.jpeg', '.png'].includes(ext)) continue;

    const srcPath = path.join(dir, entry.name);
    const baseName = path.basename(entry.name, ext);
    const dstPath = path.join(dir, `${baseName}.webp`);

    const srcStat = await fs.stat(srcPath);
    beforeBytes += srcStat.size;

    const img = sharp(srcPath);
    const meta = await img.metadata();
    let pipeline = img;
    if (meta.width && meta.width > maxWidth) {
      pipeline = pipeline.resize({ width: maxWidth, withoutEnlargement: true });
    }
    await pipeline.webp({ quality, effort: 5 }).toFile(dstPath);

    const dstStat = await fs.stat(dstPath);
    afterBytes += dstStat.size;

    await fs.unlink(srcPath);
    converted.push({
      from: `${relDir}/${entry.name}`.replace(/\\/g, '/'),
      to: `${relDir}/${baseName}.webp`.replace(/\\/g, '/'),
      beforeKB: Math.round(srcStat.size / 1024),
      afterKB: Math.round(dstStat.size / 1024),
    });
  }

  console.log(
    `${relDir}: ${converted.length} imágenes -> ${Math.round(beforeBytes / 1024)} KB => ${Math.round(afterBytes / 1024)} KB`,
  );
  return converted;
}

async function optimizeOrgLogos() {
  const dir = path.join(ROOT, 'public', 'images', 'orgs');
  const entries = await fs.readdir(dir, { withFileTypes: true });
  let before = 0;
  let after = 0;
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.png')) continue;
    const filePath = path.join(dir, entry.name);
    const buf = await fs.readFile(filePath);
    before += buf.length;
    const opt = await sharp(buf)
      .resize({ width: 160, height: 160, fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 9, palette: true, quality: 90 })
      .toBuffer();
    if (opt.length < buf.length) {
      await fs.writeFile(filePath, opt);
      after += opt.length;
    } else {
      after += buf.length;
    }
  }
  console.log(`public/images/orgs: ${Math.round(before / 1024)} KB => ${Math.round(after / 1024)} KB`);
}

async function main() {
  await convertDirToWebp('public/images/jamaica', 1400, 82);
  await convertDirToWebp('public/images/cuba', 1400, 82);
  await convertDirToWebp('public/textures', 2048, 82);
  await optimizeOrgLogos();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
