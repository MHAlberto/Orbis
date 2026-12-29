export interface HistoricalRoute {
  id: string;
  name: string;
  period: string;
  color: string;
  summary: string;
  /** Secuencia de puntos [lng, lat] */
  points: [number, number][];
}

/**
 * Grandes rutas marítimas y comerciales históricas (capa opcional ligera para 2D y 3D).
 */
export const HISTORICAL_ROUTES: HistoricalRoute[] = [
  {
    id: 'flota-indias',
    name: 'Carrera de Indias (Sevilla–Veracruz–La Habana)',
    period: 'ss. XVI–XVIII',
    color: '#9a6714',
    summary: 'Principal eje naval del Imperio español entre Andalucía, las Antillas y Nueva España.',
    points: [
      [-6.3, 36.5],
      [-15.4, 28.1],
      [-61.5, 15.0],
      [-75.5, 10.4],
      [-96.1, 19.2],
      [-82.4, 23.1],
      [-28.0, 38.6],
      [-6.3, 36.5],
    ],
  },
  {
    id: 'galeon-manila',
    name: 'Galeón de Manila (Acapulco–Manila)',
    period: '1565–1815',
    color: '#7a4b7d',
    summary: 'Ruta transpacífica que conectó durante 250 años Asia oriental con América y Europa.',
    points: [
      [-99.9, 16.8],
      [-145.0, 14.0],
      [144.8, 13.4],
      [121.0, 14.6],
    ],
  },
  {
    id: 'ruta-cabo',
    name: 'Ruta del Cabo (Lisboa–Goa–Malaca)',
    period: 'ss. XV–XVII',
    color: '#1f6b43',
    summary: 'Corredor oceánico portugués alrededor de África hacia las especias del océano Índico.',
    points: [
      [-9.1, 38.7],
      [-23.5, 15.0],
      [18.4, -33.9],
      [40.7, -15.0],
      [73.8, 15.5],
      [102.2, 2.2],
    ],
  },
  {
    id: 'seda-maritima',
    name: 'Ruta Marítima de la Seda',
    period: 'ss. II–XV',
    color: '#2c6e8f',
    summary: 'Red de navegación monzónica que enlazaba China, el sudeste asiático, India, Arabia y el Mediterráneo.',
    points: [
      [113.3, 23.1],
      [103.8, 1.3],
      [79.8, 6.9],
      [58.5, 23.6],
      [45.0, 12.8],
      [32.5, 29.9],
    ],
  },
  {
    id: 'comercio-atlantico',
    name: 'Circuito Atlántico (Europa–África Occidental–Caribe)',
    period: 'ss. XVII–XIX',
    color: '#a84b31',
    summary: 'Sistema marítimo atlántico asociado a la trata esclavista y la economía azucarera antillana.',
    points: [
      [-2.9, 53.4],
      [-1.2, 5.1],
      [-59.6, 13.1],
      [-76.8, 18.0],
      [-2.9, 53.4],
    ],
  },
];
