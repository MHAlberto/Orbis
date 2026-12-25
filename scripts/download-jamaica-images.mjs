/**
 * Descarga localmente las imágenes verificadas de dominio público y licencias abiertas
 * para el artículo de Jamaica (Wikimedia Commons / NASA / Copernicus / LoC)
 * en `public/images/jamaica/` usando la API de Wikimedia Commons para obtener
 * miniaturas optimizadas (~1200px de ancho) y carga rápida.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/images/jamaica');

const COMMONS_FILES = [
  { file: 'File:Coat_of_arms_of_Jamaica.svg', out: 'coat-of-arms.png', width: 480 },
  { file: 'File:Jamaica_relief_location_map.jpg', out: 'mapa-fisico-relieve.jpg', width: 1280 },
  { file: 'File:ISS-42_Jamaica.jpg', out: 'jamaica-orbital-eei.jpg', width: 1280 },
  { file: 'File:Blue_Mountains,_Jamaica.jpg', out: 'montanas-azules.jpg', width: 1280 },
  { file: 'File:Cockpit_Country.jpg', out: 'cockpit-country.jpg', width: 1280 },
  { file: 'File:Port-Royal_de_Jamaique._LOC_73691840.jpg', out: 'port-royal-1755.jpg', width: 1280 },
  { file: "File:King's_House,_Spanish_Town,_1840.png", out: 'kings-house-spanish-town.jpg', width: 1200 },
  { file: 'File:Jamaica_Palisadoes_Kingston;_Harbor_View_Photo_Katinka_Zuchowicz_Photography_DSC_8572-2(2).jpg', out: 'puerto-kingston-palisadoes.jpg', width: 1280 },
  { file: 'File:Hurricane_Melissa_(Copernicus_2025-10-27).png', out: 'huracan-melissa-copernicus.jpg', width: 1200 },
];

const UA = 'OrbisAtlas/1.0 (https://github.com/MHAlberto/Orbis; educational static atlas)';

async function fetchCommonsThumbUrl(fileTitle, width) {
  const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
    fileTitle,
  )}&prop=imageinfo&iiprop=url&iiurlwidth=${width}&format=json`;

  const res = await fetch(apiUrl, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`API HTTP ${res.status} para ${fileTitle}`);
  const data = await res.json();
  const pages = Object.values(data.query?.pages || {});
  const info = pages[0]?.imageinfo?.[0];
  return info?.thumburl || info?.url || null;
}

async function downloadItem(item) {
  const dest = path.join(OUT_DIR, item.out);
  const url = await fetchCommonsThumbUrl(item.file, item.width);
  if (!url) {
    console.warn(`No se encontró URL para ${item.file}`);
    return;
  }
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Descarga HTTP ${res.status} para ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(dest, buf);
  console.log(`✓ ${item.out} (${Math.round(buf.length / 1024)} KB)`);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  for (const item of COMMONS_FILES) {
    try {
      await downloadItem(item);
    } catch (err) {
      console.error(`Error en ${item.file}:`, err.message);
    }
  }
}

main();
