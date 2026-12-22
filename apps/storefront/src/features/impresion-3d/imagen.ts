/**
 * Lectura de la imagen en el navegador: se valida y se mide para proponer las medidas de la
 * pieza. El archivo no sale del equipo hasta que la persona envía la solicitud.
 */

/** Lo mismo que acepta el backend (se valida allá por contenido, no por extensión). */
export const TIPOS_IMAGEN = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_BYTES_IMAGEN = 5 * 1024 * 1024;

export interface ImagenLeida {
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
  const { width: anchoPx, height: altoPx } = mapaBits;
  mapaBits.close();
  return { anchoPx, altoPx };
}
