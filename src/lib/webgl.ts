/**
 * Detección segura de soporte WebGL para decidir entre el globo 3D y la vista 2D alternativa.
 */
export function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: true }) ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

let cachedOceanTexture: string | null = null;

/**
 * Textura equirectangular ligera (512×256) para la vista política:
 * 4x menos VRAM y generación única en cliente (cacheada en memoria).
 */
export function createPoliticalOceanTexture(): string {
  if (cachedOceanTexture !== null) return cachedOceanTexture;
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#e8eef4');
  grad.addColorStop(0.5, '#edf3f8');
  grad.addColorStop(1, '#e8eef4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(128, 150, 172, 0.22)';
  ctx.lineWidth = 0.75;

  for (let lon = -180; lon <= 180; lon += 30) {
    const x = ((lon + 180) / 360) * width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  for (let lat = -60; lat <= 60; lat += 30) {
    const y = ((90 - lat) / 180) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(105, 130, 154, 0.32)';
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();

  cachedOceanTexture = canvas.toDataURL('image/png');
  return cachedOceanTexture;
}
