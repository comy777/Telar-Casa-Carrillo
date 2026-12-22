/**
 * Lectura de la imagen en el navegador: se valida, se reduce a una rejilla de tonos y nunca
 * sale del equipo hasta que la persona envía la solicitud.
 */
import { mapaDesdePixeles, suavizar, type MapaTonos } from "./relieve";

/** Lo mismo que acepta el backend (se valida allá por contenido, no por extensión). */
export const TIPOS_IMAGEN = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_BYTES_IMAGEN = 5 * 1024 * 1024;

/**
 * Puntos por el lado mayor de la rejilla: ~0,6 mm por punto en una pieza de 120 mm, más
 * que suficiente para ver la pieza y liviano para un celular de gama media.
 */
export const RESOLUCION = 200;

export interface ImagenLeida {
  mapa: MapaTonos;
  /** Tamaño original, para la proporción exacta de la pieza. */
  anchoPx: number;
  altoPx: number;
}

export class ImagenNoValida extends Error {}

export function revisarArchivo(archivo: File): void {
  if (!(TIPOS_IMAGEN as readonly string[]).includes(archivo.type)) {
    throw new ImagenNoValida("Usa una imagen JPG, PNG o WebP.");
  }
  if (archivo.size > MAX_BYTES_IMAGEN) {
    throw new ImagenNoValida("La imagen pesa más de 5 MB. Prueba con una más liviana.");
  }
}

export async function leerImagen(archivo: File): Promise<ImagenLeida> {
  revisarArchivo(archivo);
  let mapaBits: ImageBitmap;
  try {
    mapaBits = await createImageBitmap(archivo);
  } catch {
    throw new ImagenNoValida("No pudimos abrir esa imagen. Prueba con otra.");
  }
  try {
    const { width: anchoPx, height: altoPx } = mapaBits;
    const escala = Math.min(1, RESOLUCION / Math.max(anchoPx, altoPx));
    const columnas = Math.max(2, Math.round(anchoPx * escala));
    const filas = Math.max(2, Math.round(altoPx * escala));
    const lienzo = new OffscreenCanvas(columnas, filas);
    const contexto = lienzo.getContext("2d", { willReadFrequently: true });
    if (!contexto) throw new ImagenNoValida("Tu navegador no pudo procesar la imagen.");
    contexto.imageSmoothingQuality = "high";
    contexto.drawImage(mapaBits, 0, 0, columnas, filas);
    const { data } = contexto.getImageData(0, 0, columnas, filas);
    return {
      mapa: suavizar(mapaDesdePixeles(data, columnas, filas)),
      anchoPx,
      altoPx,
    };
  } finally {
    mapaBits.close();
  }
}
