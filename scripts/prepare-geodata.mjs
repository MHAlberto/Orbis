/**
 * Script de preparación de datos geográficos locales para Orbis.
 *
 * Descarga los conjuntos de datos abiertos de Natural Earth (dominio público)
 * y texturas terrestres de relieve físico, traduce los nombres de países al
 * español mediante CLDR (Intl.DisplayNames) + diccionario curado, adjunta
 * capitales y regiones en español, simplifica propiedades innecesarias y guarda
 * los archivos optimizados dentro de `public/data/` y `public/textures/`.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geoArea } from 'd3-geo';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const TEXTURES_DIR = path.join(ROOT, 'public', 'textures');

const SOURCES = {
  countries110m:
    'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson',
  countries50m:
    'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson',
  physicalTexture:
    'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-blue-marble.jpg',
  topologyBump:
    'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png',
};

const regionDisplayNamesEs = new Intl.DisplayNames(['es'], { type: 'region' });

/** Correcciones para polígonos donde Natural Earth usa ISO_A2 = "-99" o nombres especiales */
const ISO_A2_FIXES = {
  FRA: 'FR',
  NOR: 'NO',
  KOS: 'XK',
  SOL: 'SO',
  CYN: 'CY',
  TWN: 'TW',
  PSE: 'PS',
  ESH: 'EH',
  ATA: 'AQ',
  IND: 'IN',
};

const NAME_ES_OVERRIDES = {
  FRA: 'Francia',
  NOR: 'Noruega',
  KOS: 'Kosovo',
  SOL: 'Somalilandia',
  CYN: 'Chipre del Norte',
  ESH: 'Sáhara Occidental',
  PSE: 'Palestina',
  TWN: 'Taiwán',
  FLK: 'Islas Malvinas',
  ATF: 'Tierras Australes y Antárticas Francesas',
  MKD: 'Macedonia del Norte',
  SWZ: 'Esuatini',
  CZE: 'Chequia',
  TUR: 'Turquía',
  USA: 'Estados Unidos',
  GBR: 'Reino Unido',
  RUS: 'Rusia',
  KOR: 'Corea del Sur',
  PRK: 'Corea del Norte',
  COD: 'República Democrática del Congo',
  COG: 'República del Congo',
  CAF: 'República Centroafricana',
  DOM: 'República Dominicana',
  ARE: 'Emiratos Árabes Unidos',
  BIH: 'Bosnia y Herzegovina',
  MMR: 'Birmania',
  CIV: 'Costa de Marfil',
  CPV: 'Cabo Verde',
  TLS: 'Timor Oriental',
  SYR: 'Siria',
  IRN: 'Irán',
  LAO: 'Laos',
  VNM: 'Vietnam',
  BOL: 'Bolivia',
  VEN: 'Venezuela',
  TZA: 'Tanzania',
  MDA: 'Moldavia',
  BRN: 'Brunéi',
};

const CONTINENT_ES = {
  'North America': 'América',
  'South America': 'América',
  Europe: 'Europa',
  Africa: 'África',
  Asia: 'Asia',
  Oceania: 'Oceanía',
  Antarctica: 'Antártida',
  'Seven seas (open ocean)': 'Océanos e islas oceánicas',
};

const SUBREGION_ES = {
  Caribbean: 'Caribe',
  'Central America': 'América Central',
  'Northern America': 'América del Norte',
  'South America': 'América del Sur',
  'Western Europe': 'Europa Occidental',
  'Northern Europe': 'Europa del Norte',
  'Southern Europe': 'Europa del Sur',
  'Eastern Europe': 'Europa Oriental',
  'Northern Africa': 'África del Norte',
  'Western Africa': 'África Occidental',
  'Eastern Africa': 'África Oriental',
  'Middle Africa': 'África Central',
  'Southern Africa': 'África Austral',
  'Western Asia': 'Asia Occidental',
  'Central Asia': 'Asia Central',
  'Southern Asia': 'Asia del Sur',
  'Eastern Asia': 'Asia Oriental',
  'South-Eastern Asia': 'Sudeste Asiático',
  'Australia and New Zealand': 'Australia y Nueva Zelanda',
  Melanesia: 'Melanesia',
  Micronesia: 'Micronesia',
  Polynesia: 'Polinesia',
  Antarctica: 'Antártida',
  'Seven seas (open ocean)': 'Islas oceánicas',
};

/** Capitales en español por código ISO-A2 */
const CAPITALS_ES = {
  AF: 'Kabul',
  AL: 'Tirana',
  DE: 'Berlín',
  AD: 'Andorra la Vieja',
  AO: 'Luanda',
  AG: 'Saint John',
  SA: 'Riad',
  DZ: 'Argel',
  AR: 'Buenos Aires',
  AM: 'Ereván',
  AU: 'Canberra',
  AT: 'Viena',
  AZ: 'Bakú',
  BS: 'Nasáu',
  BD: 'Daca',
  BB: 'Bridgetown',
  BH: 'Manama',
  BE: 'Bruselas',
  BZ: 'Belmopán',
  BJ: 'Porto-Novo',
  BY: 'Minsk',
  MM: 'Naipyidó',
  BO: 'Sucre / La Paz',
  BA: 'Sarajevo',
  BW: 'Gaborone',
  BR: 'Brasilia',
  BN: 'Bandar Seri Begawan',
  BG: 'Sofía',
  BF: 'Uagadugú',
  BI: 'Gitega',
  BT: 'Timbu',
  CV: 'Praia',
  KH: 'Nom Pen',
  CM: 'Yaundé',
  CA: 'Ottawa',
  QA: 'Doha',
  TD: 'Yamena',
  CL: 'Santiago',
  CN: 'Pekín',
  CY: 'Nicosia',
  CO: 'Bogotá',
  KM: 'Moroni',
  KP: 'Pionyang',
  KR: 'Seúl',
  CI: 'Yamusukro',
  CR: 'San José',
  HR: 'Zagreb',
  CU: 'La Habana',
  DK: 'Copenhague',
  DM: 'Roseau',
  EC: 'Quito',
  EG: 'El Cairo',
  SV: 'San Salvador',
  AE: 'Abu Dabi',
  ER: 'Asmara',
  SK: 'Bratislava',
  SI: 'Liubliana',
  ES: 'Madrid',
  US: 'Washington D. C.',
  EE: 'Tallin',
  SZ: 'Mbabane',
  ET: 'Adís Abeba',
  PH: 'Manila',
  FI: 'Helsinki',
  FJ: 'Suva',
  FR: 'París',
  GA: 'Libreville',
  GM: 'Banjul',
  GE: 'Tiflis',
  GH: 'Acra',
  GD: 'Saint George',
  GR: 'Atenas',
  GL: 'Nuuk',
  GT: 'Ciudad de Guatemala',
  GN: 'Conakri',
  GQ: 'Malabo',
  GW: 'Bisáu',
  GY: 'Georgetown',
  HT: 'Puerto Príncipe',
  HN: 'Tegucigalpa',
  HU: 'Budapest',
  IN: 'Nueva Delhi',
  ID: 'Yakarta',
  IQ: 'Bagdad',
  IR: 'Teherán',
  IE: 'Dublín',
  IS: 'Reikiavik',
  IL: 'Jerusalén',
  IT: 'Roma',
  JM: 'Kingston',
  JP: 'Tokio',
  JO: 'Amán',
  KZ: 'Astaná',
  KE: 'Nairobi',
  KG: 'Biskek',
  KI: 'Tarawa Sur',
  XK: 'Pristina',
  KW: 'Ciudad de Kuwait',
  LA: 'Vientián',
  LS: 'Maseru',
  LV: 'Riga',
  LB: 'Beirut',
  LR: 'Monrovia',
  LY: 'Trípoli',
  LI: 'Vaduz',
  LT: 'Vilna',
  LU: 'Luxemburgo',
  MK: 'Skopie',
  MG: 'Antananarivo',
  MY: 'Kuala Lumpur',
  MW: 'Lilongüe',
  MV: 'Malé',
  ML: 'Bamako',
  MT: 'La Valeta',
  MA: 'Rabat',
  MU: 'Port Louis',
  MR: 'Nuakchot',
  MX: 'Ciudad de México',
  MD: 'Chisináu',
  MC: 'Mónaco',
  MN: 'Ulán Bator',
  ME: 'Podgorica',
  MZ: 'Maputo',
  NA: 'Windhoek',
  NP: 'Katmandú',
  NI: 'Managua',
  NE: 'Niamey',
  NG: 'Abuya',
  NO: 'Oslo',
  NZ: 'Wellington',
  OM: 'Mascate',
  NL: 'Ámsterdam',
  PK: 'Islamabad',
  PA: 'Ciudad de Panamá',
  PG: 'Port Moresby',
  PY: 'Asunción',
  PE: 'Lima',
  PL: 'Varsovia',
  PT: 'Lisboa',
  PR: 'San Juan',
  GB: 'Londres',
  CF: 'Bangui',
  CZ: 'Praga',
  CG: 'Brazzaville',
  CD: 'Kinsasa',
  DO: 'Santo Domingo',
  RW: 'Kigali',
  RO: 'Bucarest',
  RU: 'Moscú',
  SB: 'Honiara',
  WS: 'Apia',
  KN: 'Basseterre',
  SM: 'San Marino',
  VC: 'Kingstown',
  LC: 'Castries',
  ST: 'Santo Tomé',
  SN: 'Dakar',
  RS: 'Belgrado',
  SC: 'Victoria',
  SL: 'Freetown',
  SG: 'Singapur',
  SY: 'Damasco',
  SO: 'Mogadiscio',
  LK: 'Sri Jayawardenepura Kotte',
  ZA: 'Pretoria / Ciudad del Cabo',
  SD: 'Jartum',
  SS: 'Yuba',
  SE: 'Estocolmo',
  CH: 'Berna',
  SR: 'Paramaribo',
  TH: 'Bangkok',
  TW: 'Taipéi',
  TZ: 'Dodoma',
  TJ: 'Dusambé',
  TL: 'Dili',
  TG: 'Lomé',
  TO: 'Nukualofa',
  TT: 'Puerto España',
  TN: 'Túnez',
  TM: 'Asjabad',
  TR: 'Ankara',
  UA: 'Kiev',
  UG: 'Kampala',
  UY: 'Montevideo',
  UZ: 'Taskent',
  VU: 'Port Vila',
  VE: 'Caracas',
  VN: 'Hanói',
  YE: 'Saná',
  DJ: 'Yibuti',
  ZM: 'Lusaka',
  ZW: 'Harare',
  PS: 'Ramala / Jerusalén Este',
  EH: 'El Aaiún',
  FK: 'Puerto Argentino / Stanley',
  NC: 'Numea',
};

function slugify(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function roundCoords(coords, decimals) {
  if (typeof coords[0] === 'number') {
    const factor = 10 ** decimals;
    return [
      Math.round(coords[0] * factor) / factor,
      Math.round(coords[1] * factor) / factor,
    ];
  }
  return coords.map((c) => roundCoords(c, decimals));
}

function sqSegDist(p, a, b) {
  let x = a[0];
  let y = a[1];
  let dx = b[0] - x;
  let dy = b[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = b[0];
      y = b[1];
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
}

function douglasPeucker(pts, sqTol) {
  const n = pts.length;
  if (n <= 4) return pts;
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop();
    let maxSq = 0;
    let idx = -1;
    for (let i = first + 1; i < last; i++) {
      const sq = sqSegDist(pts[i], pts[first], pts[last]);
      if (sq > maxSq) {
        maxSq = sq;
        idx = i;
      }
    }
    if (maxSq > sqTol && idx !== -1) {
      keep[idx] = 1;
      stack.push([first, idx], [idx, last]);
    }
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    if (keep[i]) out.push(pts[i]);
  }
  return out;
}

function ringBboxSpan(ring) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return Math.max(maxX - minX, maxY - minY);
}

function signedRingArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return area / 2;
}

/**
 * Simplificación adaptativa de Douglas-Peucker sobre anillos cerrados.
 * Conserva el 100 % de las islas y territorios insulares (nunca elimina anillos),
 * garantizando que ningún anillo invierta su orientación esférica ni colapse a área cero.
 */
function simplifyRingAdaptive(ring, isExterior = true) {
  const origArea = signedRingArea(ring);
  const span = ringBboxSpan(ring);
  const tol = span < 1.0 ? 0.02 : span < 3.5 ? 0.06 : 0.16;
  const decimals = span < 2.0 ? 3 : 2;
  const factor = 10 ** decimals;
  const round = (pt) => [Math.round(pt[0] * factor) / factor, Math.round(pt[1] * factor) / factor];

  const isClosed =
    ring.length > 1 &&
    ring[0][0] === ring[ring.length - 1][0] &&
    ring[0][1] === ring[ring.length - 1][1];
  const open = isClosed ? ring.slice(0, -1) : ring.slice();

  const validate = (candidate) => {
    if (!candidate || candidate.length < 4) return false;
    const area = signedRingArea(candidate);
    if (Math.abs(area) < 1e-10) return false;
    if (origArea !== 0 && Math.sign(area) !== Math.sign(origArea)) return false;
    if (isExterior) {
      const sph = geoArea({ type: 'Polygon', coordinates: [candidate] });
      if (!Number.isFinite(sph) || sph > 2 * Math.PI) return false;
    }
    return true;
  };

  if (open.length <= 4) {
    const rounded = ring.map(round);
    return validate(rounded) ? rounded : ring;
  }

  let farIdx = 0;
  let farDist = -1;
  for (let i = 1; i < open.length; i++) {
    const d = (open[i][0] - open[0][0]) ** 2 + (open[i][1] - open[0][1]) ** 2;
    if (d > farDist) {
      farDist = d;
      farIdx = i;
    }
  }

  const sqTol = tol * tol;
  const part1 = douglasPeucker(open.slice(0, farIdx + 1), sqTol);
  const part2 = douglasPeucker(open.slice(farIdx).concat([open[0]]), sqTol);
  const merged = part1.slice(0, -1).concat(part2).map(round);

  const dedup = [merged[0]];
  for (let i = 1; i < merged.length; i++) {
    const prev = dedup[dedup.length - 1];
    if (merged[i][0] !== prev[0] || merged[i][1] !== prev[1]) {
      dedup.push(merged[i]);
    }
  }
  if (
    dedup.length >= 2 &&
    (dedup[0][0] !== dedup[dedup.length - 1][0] || dedup[0][1] !== dedup[dedup.length - 1][1])
  ) {
    dedup.push(dedup[0]);
  }

  if (validate(dedup)) {
    return dedup;
  }

  // Fallback seguro: conservar geometría original redondeada a 3 decimales (o exacta si sigue siendo inválida)
  const fallback = ring.map((pt) => [Math.round(pt[0] * 1000) / 1000, Math.round(pt[1] * 1000) / 1000]);
  return validate(fallback) ? fallback : ring;
}

function buildAtlasGeoJSON(clean50) {
  const features = clean50.features.map((feat) => {
    const processPoly = (poly) => poly.map((ring, idx) => simplifyRingAdaptive(ring, idx === 0));
    const coords =
      feat.geometry.type === 'Polygon'
        ? processPoly(feat.geometry.coordinates)
        : feat.geometry.coordinates.map(processPoly);
    const out = {
      ...feat,
      geometry: {
        type: feat.geometry.type,
        coordinates: coords,
      },
    };
    const sphArea = geoArea(out);
    if (!Number.isFinite(sphArea) || sphArea > 2 * Math.PI) {
      throw new Error(`Polígono invertido detectado tras simplificar: ${feat.properties.id} (${sphArea})`);
    }
    return out;
  });
  return {
    type: 'FeatureCollection',
    features,
  };
}

function computePolygonCentroid(geometry) {
  let largestRing = [];
  let largestArea = -1;

  const ringArea = (ring) => {
    let area = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    }
    return Math.abs(area / 2);
  };

  if (geometry.type === 'Polygon') {
    largestRing = geometry.coordinates[0] || [];
  } else if (geometry.type === 'MultiPolygon') {
    for (const poly of geometry.coordinates) {
      const ring = poly[0] || [];
      const a = ringArea(ring);
      if (a > largestArea) {
        largestArea = a;
        largestRing = ring;
      }
    }
  }

  if (!largestRing.length) return [0, 0];
  let sumLng = 0;
  let sumLat = 0;
  for (const [lng, lat] of largestRing) {
    sumLng += lng;
    sumLat += lat;
  }
  return [
    Math.round((sumLat / largestRing.length) * 100) / 100,
    Math.round((sumLng / largestRing.length) * 100) / 100,
  ];
}

function resolveCountryProps(rawProps, geometry) {
  const adm0 = rawProps.ADM0_A3 || rawProps.ISO_A3 || '';
  const rawIso2 = rawProps.ISO_A2 && rawProps.ISO_A2 !== '-99' ? rawProps.ISO_A2 : rawProps.ISO_A2_EH;
  const iso2 = (ISO_A2_FIXES[adm0] || (rawIso2 && rawIso2 !== '-99' ? rawIso2 : '')).toUpperCase();
  const iso3 = (rawProps.ISO_A3 && rawProps.ISO_A3 !== '-99' ? rawProps.ISO_A3 : adm0).toUpperCase();

  let nameEs = NAME_ES_OVERRIDES[adm0] || NAME_ES_OVERRIDES[iso3];
  if (!nameEs && iso2 && iso2.length === 2) {
    try {
      const display = regionDisplayNamesEs.of(iso2);
      if (display && display !== iso2) {
        nameEs = display;
      }
    } catch {
      // Fallback below
    }
  }
  if (!nameEs) {
    nameEs = rawProps.NAME_ES || rawProps.NAME || rawProps.ADMIN || 'Territorio';
  }

  const continent = CONTINENT_ES[rawProps.CONTINENT] || rawProps.CONTINENT || 'Mundo';
  const region = SUBREGION_ES[rawProps.SUBREGION] || rawProps.SUBREGION || continent;
  const capital = CAPITALS_ES[iso2] || '';

  const [fallbackLat, fallbackLng] = computePolygonCentroid(geometry);
  const lat = typeof rawProps.LABEL_Y === 'number' ? Math.round(rawProps.LABEL_Y * 100) / 100 : fallbackLat;
  const lng = typeof rawProps.LABEL_X === 'number' ? Math.round(rawProps.LABEL_X * 100) / 100 : fallbackLng;
  const pop = typeof rawProps.POP_EST === 'number' && rawProps.POP_EST > 0 ? Math.round(rawProps.POP_EST) : null;
  const labelRank = typeof rawProps.LABELRANK === 'number' ? rawProps.LABELRANK : 4;

  return {
    id: iso3 || slugify(nameEs),
    slug: slugify(nameEs),
    iso2,
    iso3,
    name: nameEs,
    nameEn: rawProps.NAME || rawProps.ADMIN || nameEs,
    capital,
    continent,
    region,
    lat,
    lng,
    pop,
    labelRank,
    category: 'paises',
    featureType: 'País',
  };
}

async function downloadJson(url) {
  console.log(`Descargando ${url}...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} al descargar ${url}`);
  return res.json();
}

async function downloadBinary(url, dest) {
  console.log(`Descargando textura ${url}...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} al descargar ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(dest, buf);
  console.log(`Guardado ${path.relative(ROOT, dest)} (${Math.round(buf.length / 1024)} KB)`);
}

function cleanGeoJSON(raw, decimals) {
  const features = raw.features
    .filter((f) => f.geometry && f.properties?.ADM0_A3 !== 'ATA') // Mantener Antártida como etiqueta continental para no deformar proyección 2D/3D ni saturar polo sur, o podemos incluirla
    .map((f) => ({
      type: 'Feature',
      properties: resolveCountryProps(f.properties || {}, f.geometry),
      geometry: {
        type: f.geometry.type,
        coordinates: roundCoords(f.geometry.coordinates, decimals),
      },
    }));

  // Incluir también Antártida suavemente para el globo 3D
  const antarctica = raw.features.find((f) => f.properties?.ADM0_A3 === 'ATA');
  if (antarctica && antarctica.geometry) {
    features.push({
      type: 'Feature',
      properties: {
        ...resolveCountryProps(antarctica.properties, antarctica.geometry),
        name: 'Antártida',
        slug: 'antartida',
        continent: 'Antártida',
        region: 'Antártida',
        featureType: 'Continente',
        category: 'continentes',
        lat: -82,
        lng: 0,
      },
      geometry: {
        type: antarctica.geometry.type,
        coordinates: roundCoords(antarctica.geometry.coordinates, decimals),
      },
    });
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}

async function main() {
  const localOnly = process.argv.includes('--local');
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(TEXTURES_DIR, { recursive: true });

  const out110 = path.join(DATA_DIR, 'countries-110m.geojson');
  const out50 = path.join(DATA_DIR, 'countries-50m.geojson');
  const outAtlas = path.join(DATA_DIR, 'countries-atlas.geojson');

  let clean50;
  if (localOnly) {
    clean50 = JSON.parse(await fs.readFile(out50, 'utf8'));
  } else {
    const [raw110, raw50] = await Promise.all([
      downloadJson(SOURCES.countries110m),
      downloadJson(SOURCES.countries50m),
    ]);

    const clean110 = cleanGeoJSON(raw110, 2);
    clean50 = cleanGeoJSON(raw50, 3);

    await fs.writeFile(out110, JSON.stringify(clean110));
    await fs.writeFile(out50, JSON.stringify(clean50));

    const size110 = Math.round((await fs.stat(out110)).size / 1024);
    const size50 = Math.round((await fs.stat(out50)).size / 1024);
    console.log(`Guardado countries-110m.geojson (${clean110.features.length} entidades, ${size110} KB)`);
    console.log(`Guardado countries-50m.geojson (${clean50.features.length} entidades, ${size50} KB)`);
  }

  // Generar capa unificada optimizada (todas las 242 entidades e islas de 50m con simplificación Douglas-Peucker)
  const atlasGeo = buildAtlasGeoJSON(clean50);
  await fs.writeFile(outAtlas, JSON.stringify(atlasGeo));
  const sizeAtlas = Math.round((await fs.stat(outAtlas)).size / 1024);
  console.log(`Guardado countries-atlas.geojson (${atlasGeo.features.length} entidades, ${sizeAtlas} KB)`);

  // Generar índice ligero de países (sin geometrías) para búsqueda instantánea y catálogo
  const countriesIndex = clean50.features
    .filter((f) => f.properties.iso3 !== 'ATA')
    .map((f) => f.properties)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const outIndex = path.join(DATA_DIR, 'countries-index.json');
  await fs.writeFile(outIndex, JSON.stringify(countriesIndex, null, 2));
  console.log(`Guardado countries-index.json (${countriesIndex.length} países/territorios)`);

  if (!localOnly) {
    await Promise.all([
      downloadBinary(SOURCES.physicalTexture, path.join(TEXTURES_DIR, 'earth-physical.jpg')),
      downloadBinary(SOURCES.topologyBump, path.join(TEXTURES_DIR, 'earth-topology.png')),
    ]);
  }

  console.log('Preparación de datos geográficos completada con éxito.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
