/**
 * Descarga localmente las imágenes verificadas de Wikimedia Commons / NASA / LoC / NARA / UNESCO
 * para el artículo de Cuba en `public/images/cuba/` en resolución optimizada (~1200px).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/images/cuba');
const UA = 'OrbisAtlas/1.0 (https://github.com/MHAlberto/Orbis; educational static atlas)';

const FILES = [
  { file: 'File:Coat_of_arms_of_Cuba.svg', out: 'coat-of-arms.png', width: 480 },
  { file: 'File:Cuba_physical_map.svg', out: 'mapa-fisico.png', width: 1280 },
  { file: 'File:Cuba_map.svg', out: 'mapa-politico.png', width: 1280 },
  { file: 'File:Satellite_image_of_Cuba_in_November_2001.jpg', out: 'cuba-satelital-modis.jpg', width: 1280 },
  { file: 'File:Heavy_Sediment_in_the_Gulf_of_Batabano_(MODIS_2024-11-20).jpg', out: 'golfo-batabano-rafael-2024.jpg', width: 1280 },
  { file: 'File:Map_of_the_island_of_Cuba_-_compiled_from_the_most_reliable_Spanish_authorities._LOC_2010587903.jpg', out: 'mapa-historico-1855.jpg', width: 1280 },
  { file: 'File:El_Capitolio_Nacional,_La_Habana,_Cuba_(33966566398).jpg', out: 'capitolio-la-habana.jpg', width: 1280 },
  { file: 'File:Plaza_de_la_Catedral_de_San_Cristobal_de_La_Habana_Cuba.JPG', out: 'plaza-catedral-habana.jpg', width: 1200 },
  { file: 'File:Cuba_Trinidad_Pano_(www.pixinn.net).jpg', out: 'trinidad-panoramica.jpg', width: 1200 },
  { file: 'File:San_Pedro_de_la_Roca_Castle,_Santiago_de_Cuba-112469.jpg', out: 'castillo-morro-santiago.jpg', width: 1200 },
  { file: 'File:VinalesValleyCuba.jpg', out: 'valle-vinales.jpg', width: 1200 },
  { file: 'File:2012-02-Sierra_Maestra_Turquino_Nationalpark_Kuba_03_anagoria.JPG', out: 'sierra-maestra.jpg', width: 1200 },
  { file: 'File:USS_Maine_color_1898.jpg', out: 'uss-maine-1898.jpg', width: 1200 },
  { file: 'File:Cuban_missiles.jpg', out: 'misiles-san-cristobal-1962.jpg', width: 1200 },
  { file: 'File:Natilla_Jimenez.jpg', out: 'beisbol-natilla-jimenez-1946.jpg', width: 800 },
];

async function fetchThumbUrl(fileTitle, width) {
  const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
    fileTitle,
  )}&prop=imageinfo&iiprop=url&iiurlwidth=${width}&format=json`;
  const res = await fetch(apiUrl, { headers: { 'User-Agent': UA } });
  if (!res.ok) return null;
  const data = await res.json();
  const page = Object.values(data.query?.pages || {})[0];
  return page?.imageinfo?.[0]?.thumburl || page?.imageinfo?.[0]?.url || null;
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  for (const item of FILES) {
    try {
      const url = await fetchThumbUrl(item.file, item.width);
      if (!url) {
        console.warn(`✗ Sin URL: ${item.out} (${item.file})`);
        continue;
      }
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!res.ok) {
        console.warn(`✗ HTTP ${res.status}: ${item.out}`);
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      await fs.writeFile(path.join(OUT_DIR, item.out), buf);
      console.log(`✓ ${item.out} (${Math.round(buf.length / 1024)} KB)`);
    } catch (e) {
      console.warn(`✗ Error ${item.out}:`, e.message);
    }
  }
}

main();
