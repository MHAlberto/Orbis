/**
 * Descarga localmente los emblemas/logos de organizaciones internacionales
 * desde Wikimedia Commons hacia `public/images/orgs/` en tamaño optimizado (~160px).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/images/orgs');
const UA = 'OrbisAtlas/1.0 (https://github.com/MHAlberto/Orbis; educational static atlas)';

const ORGS = [
  { key: 'onu', file: 'File:Emblem_of_the_United_Nations.svg' },
  { key: 'omc', file: 'File:World_Trade_Organization_(logo_and_wordmark).svg' },
  { key: 'fmi', file: 'File:International_Monetary_Fund_logo.svg' },
  { key: 'bm', file: 'File:World_Bank_Group_logo.svg' },
  { key: 'unesco', file: 'File:UNESCO_logo.svg' },
  { key: 'commonwealth', file: 'File:Flag_of_the_Commonwealth_of_Nations.svg' },
  { key: 'isa', file: 'File:International_Seabed_Authority_logo.png' },
  { key: 'caricom', file: 'File:Flag_of_CARICOM.svg' },
  { key: 'oea', file: 'File:Flag_of_the_Organization_of_American_States.svg' },
  { key: 'celac', file: 'File:CELAC_logo.svg' },
  { key: 'bid', file: 'File:Inter-American_Development_Bank_logo.svg' },
  { key: 'otan', file: 'File:Flag_of_NATO.svg' },
  { key: 'ue', file: 'File:Flag_of_Europe.svg' },
  { key: 'ua', file: 'File:Flag_of_the_African_Union.svg' },
  { key: 'asean', file: 'File:Emblem_of_ASEAN.svg' },
  { key: 'usa', file: 'File:Flag_of_the_United_States.svg' },
];

async function fetchThumb(fileTitle) {
  const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
    fileTitle,
  )}&prop=imageinfo&iiprop=url&iiurlwidth=160&format=json`;
  const res = await fetch(apiUrl, { headers: { 'User-Agent': UA } });
  if (!res.ok) return null;
  const data = await res.json();
  const page = Object.values(data.query?.pages || {})[0];
  return page?.imageinfo?.[0]?.thumburl || page?.imageinfo?.[0]?.url || null;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  for (const org of ORGS) {
    try {
      const url = await fetchThumb(org.file);
      if (!url) {
        console.warn(`✗ Sin URL: ${org.key} (${org.file})`);
        continue;
      }
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!res.ok) {
        console.warn(`✗ HTTP ${res.status}: ${org.key}`);
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      const outPath = path.join(OUT_DIR, `${org.key}.png`);
      await fs.writeFile(outPath, buf);
      console.log(`✓ ${org.key}.png (${Math.round(buf.length / 1024)} KB)`);
    } catch (e) {
      console.warn(`✗ Error ${org.key}:`, e.message);
    }
  }
}

main();
