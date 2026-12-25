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

/**
 * Genera localmente en un canvas una textura equirectangular minimalista para la vista política:
 * océano azul-gris pálido de estética editorial con retícula geográfica sutil (meridianos y paralelos).
 */
export function createPoliticalOceanTexture(): string {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Fondo oceánico claro y discreto
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#e9eff4');
  grad.addColorStop(0.5, '#eef3f7');
  grad.addColorStop(1, '#e9eff4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Retícula geográfica cada 30°
  ctx.strokeStyle = 'rgba(130, 152, 173, 0.24)';
  ctx.lineWidth = 1;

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

  // Línea del Ecuador ligeramente más definida
  ctx.strokeStyle = 'rgba(105, 130, 154, 0.34)';
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();

  return canvas.toDataURL('image/png');
}
