/** Medidas de una placa a partir de la proporción de la imagen. Mismos límites que el backend. */
export const LADO_MIN_MM = 20;
export const LADO_MAX_MM = 300;

/** Ancho y alto en mm para un lado mayor dado, o null si el lado corto queda por debajo del mínimo. */
export function medidas(anchoPx: number, altoPx: number, ladoMayorMm: number): { anchoMm: number; altoMm: number } | null {
  const proporcion = Math.min(anchoPx, altoPx) / Math.max(anchoPx, altoPx);
  const ladoMenor = Math.round(ladoMayorMm * proporcion);
  if (ladoMenor < LADO_MIN_MM) return null;
  return anchoPx >= altoPx ? { anchoMm: ladoMayorMm, altoMm: ladoMenor } : { anchoMm: ladoMenor, altoMm: ladoMayorMm };
}

/** El lado mayor más pequeño con el que el lado corto aún llega al mínimo imprimible. */
export function ladoMayorMinimo(anchoPx: number, altoPx: number): number {
  const proporcion = Math.min(anchoPx, altoPx) / Math.max(anchoPx, altoPx);
  return Math.max(LADO_MIN_MM, Math.ceil((LADO_MIN_MM - 0.5) / proporcion));
}
