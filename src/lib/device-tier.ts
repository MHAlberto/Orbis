export interface DeviceQualityProfile {
  tier: 'low' | 'high';
  textureWidth: number;
  textureHeight: number;
  pickWidth: number;
  pickHeight: number;
  maxPixelRatio: number;
  antialias: boolean;
  sphereSegmentsW: number;
  sphereSegmentsH: number;
  maxLabels: number;
  showAtmosphere: boolean;
  reducedMotion: boolean;
}

/**
 * Perfila la capacidad real del dispositivo para adaptar textura, DPR,
 * antialiasing y densidad de etiquetas en el globo 3D sin sacrificar fluidez.
 */
export function getDeviceQualityProfile(): DeviceQualityProfile {
  if (typeof window === 'undefined') {
    return {
      tier: 'low',
      textureWidth: 2048,
      textureHeight: 1024,
      pickWidth: 1024,
      pickHeight: 512,
      maxPixelRatio: 1.25,
      antialias: false,
      sphereSegmentsW: 48,
      sphereSegmentsH: 36,
      maxLabels: 16,
      showAtmosphere: false,
      reducedMotion: false,
    };
  }

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };

  const reducedMotion = Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const isSmallScreen = window.innerWidth < 768;
  const lowMemory = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  const lowCores =
    typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4;
  const saveData = Boolean(nav.connection?.saveData);
  const slowNet =
    nav.connection?.effectiveType === '2g' || nav.connection?.effectiveType === 'slow-2g';

  const isLowTier = isSmallScreen || lowMemory || lowCores || saveData || slowNet;

  if (isLowTier) {
    return {
      tier: 'low',
      textureWidth: 1024,
      textureHeight: 512,
      pickWidth: 512,
      pickHeight: 256,
      maxPixelRatio: 1.15,
      antialias: false,
      sphereSegmentsW: 40,
      sphereSegmentsH: 30,
      maxLabels: 14,
      showAtmosphere: false,
      reducedMotion,
    };
  }

  return {
    tier: 'high',
    textureWidth: 2048,
    textureHeight: 1024,
    pickWidth: 1024,
    pickHeight: 512,
    maxPixelRatio: 1.5,
    antialias: true,
    sphereSegmentsW: 56,
    sphereSegmentsH: 42,
    maxLabels: 24,
    showAtmosphere: true,
    reducedMotion,
  };
}
