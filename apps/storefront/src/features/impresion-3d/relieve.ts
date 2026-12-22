/**
 * De imagen a pieza imprimible: un mapa de tonos se vuelve una malla 3D cerrada (sólida),
 * medida en milímetros. Módulo puro, sin DOM ni Three.js, para poder probarlo y reutilizarlo.
 *
 * Ejes: X a lo ancho, Y a lo alto (la fila 0 de la imagen queda arriba) y Z es el grosor,
 * hacia quien mira. La base apoya en Z = 0.
 */
import type { Schema } from "@telar/api-client";

/** Las placas que salen directo de la imagen. La figura (FIGURINE) la diseña la familia: no pasa por aquí. */
export type ModoPlaca = Exclude<Schema<"PrintMode">, "FIGURINE">;

/** Tonos de la imagen, fila por fila: 0 es negro y 1 es blanco (o transparente). */
export interface MapaTonos {
  columnas: number;
  filas: number;
  luz: Float32Array;
}

export interface Parametros {
  modo: ModoPlaca;
  anchoMm: number;
  altoMm: number;
  /** Altura máxima del relieve sobre la base. */
  relieveMm: number;
  /** Si los tonos claros (en vez de los oscuros) quedan arriba. */
  invertir: boolean;
}

/**
 * Grosor de la base según el tipo de pieza. La litofanía necesita una lámina mínima para que
 * la luz pase sin que se rompa; el relieve y la silueta, una placa firme que los sostenga.
 * Son los mismos de PRINT_BASE_MM en el backend, que los usa al cotizar: si cambian, van juntos.
 */
export const BASE_MM: Record<ModoPlaca, number> = {
  LITHOPHANE: 0.8,
  RELIEF: 2,
  SILHOUETTE: 1.5,
};

/** En la silueta, desde qué oscuridad un punto pertenece a la figura. */
export const UMBRAL_SILUETA = 0.5;

/** Lado mínimo de la pieza en mm (lo que imprime el taller). */
export const LADO_MIN_MM = 20;
export const LADO_MAX_MM = 300;

/** Luminancia percibida (Rec. 709). Lo transparente cuenta como blanco: no levanta relieve. */
export function mapaDesdePixeles(rgba: Uint8ClampedArray, columnas: number, filas: number): MapaTonos {
  if (rgba.length !== columnas * filas * 4) throw new Error("El tamaño de los píxeles no coincide con el mapa");
  const luz = new Float32Array(columnas * filas);
  for (let i = 0; i < luz.length; i++) {
    const r = rgba[i * 4]!;
    const g = rgba[i * 4 + 1]!;
    const b = rgba[i * 4 + 2]!;
    const alfa = rgba[i * 4 + 3]! / 255;
    const tono = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    luz[i] = tono * alfa + (1 - alfa);
  }
  return { columnas, filas, luz };
}

/** Promedio 3×3: quita el ruido de la foto sin perder la forma. Los bordes usan sus vecinos. */
export function suavizar(mapa: MapaTonos): MapaTonos {
  const { columnas, filas, luz } = mapa;
  const salida = new Float32Array(luz.length);
  for (let y = 0; y < filas; y++) {
    for (let x = 0; x < columnas; x++) {
      let suma = 0;
      let cuenta = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= filas) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= columnas) continue;
          suma += luz[yy * columnas + xx]!;
          cuenta++;
        }
      }
      salida[y * columnas + x] = suma / cuenta;
    }
  }
  return { columnas, filas, luz: salida };
}

/**
 * Cuánto se levanta cada punto, de 0 (solo base) a 1 (relieve completo). Por defecto lo oscuro
 * sube: en la litofanía, más material es más sombra a contraluz.
 */
export function elevaciones(mapa: MapaTonos, modo: ModoPlaca, invertir: boolean): Float32Array {
  const salida = new Float32Array(mapa.luz.length);
  for (let i = 0; i < salida.length; i++) {
    const oscuridad = invertir ? mapa.luz[i]! : 1 - mapa.luz[i]!;
    salida[i] = modo === "SILHOUETTE" ? (oscuridad >= UMBRAL_SILUETA ? 1 : 0) : oscuridad;
  }
  return salida;
}

export interface Malla {
  /** Cara de arriba: rejilla indexada (sombreado suave). */
  superficie: {
    posiciones: Float32Array;
    indices: Uint32Array;
    elevacion: Float32Array;
  };
  /** Paredes y fondo: triángulos sueltos (sombreado plano, aristas nítidas). */
  cuerpo: { posiciones: Float32Array };
  anchoMm: number;
  altoMm: number;
  /** Grosor total máximo, en mm. */
  grosorMm: number;
}

/**
 * Construye el sólido: la superficie con las alturas, el fondo plano y cuatro paredes que los
 * unen. Las caras miran hacia afuera (sentido antihorario visto desde fuera), así la malla
 * es cerrada y se puede exportar tal cual a un laminador.
 */
export function construirMalla(mapa: MapaTonos, p: Parametros): Malla {
  const { columnas: nx, filas: ny } = mapa;
  if (nx < 2 || ny < 2) throw new Error("El mapa necesita al menos 2×2 puntos");
  const base = BASE_MM[p.modo];
  const elevacion = elevaciones(mapa, p.modo, p.invertir);
  const pasoX = p.anchoMm / (nx - 1);
  const pasoY = p.altoMm / (ny - 1);
  const x0 = -p.anchoMm / 2;
  const y0 = p.altoMm / 2;
  const xDe = (i: number) => x0 + i * pasoX;
  const yDe = (j: number) => y0 - j * pasoY;
  const zDe = (i: number, j: number) => base + elevacion[j * nx + i]! * p.relieveMm;

  const posiciones = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = (j * nx + i) * 3;
      posiciones[k] = xDe(i);
      posiciones[k + 1] = yDe(j);
      posiciones[k + 2] = zDe(i, j);
    }
  }

  // Y baja con j: (a, c, b) queda antihorario visto desde +Z.
  const indices = new Uint32Array((nx - 1) * (ny - 1) * 6);
  let t = 0;
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      indices.set([a, c, b, b, c, d], t);
      t += 6;
    }
  }

  // Perímetro en sentido horario visto desde +Z (arriba → derecha → abajo → izquierda).
  // Cada pared une un punto con el siguiente; con este orden de vértices mira hacia afuera.
  const borde: Array<[number, number]> = [];
  for (let i = 0; i < nx - 1; i++) borde.push([i, 0]);
  for (let j = 0; j < ny - 1; j++) borde.push([nx - 1, j]);
  for (let i = nx - 1; i > 0; i--) borde.push([i, ny - 1]);
  for (let j = ny - 1; j > 0; j--) borde.push([0, j]);

  const cuerpo = new Float32Array((borde.length * 2 + (nx - 1) * (ny - 1) * 2) * 9);
  let c = 0;
  const triangulo = (...v: number[]) => {
    cuerpo.set(v, c);
    c += 9;
  };
  borde.forEach(([i, j], n) => {
    const [i2, j2] = borde[(n + 1) % borde.length]!;
    const [ax, ay, az] = [xDe(i), yDe(j), zDe(i, j)];
    const [bx, by, bz] = [xDe(i2), yDe(j2), zDe(i2, j2)];
    triangulo(ax, ay, 0, bx, by, bz, bx, by, 0);
    triangulo(ax, ay, 0, ax, ay, az, bx, by, bz);
  });
  // Fondo: la misma rejilla en Z = 0, mirando hacia -Z. Compartir los puntos del borde con las
  // paredes evita uniones en «T» y deja cada arista en exactamente dos caras.
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const [xa, xb, ya, yb] = [xDe(i), xDe(i + 1), yDe(j), yDe(j + 1)];
      triangulo(xa, ya, 0, xb, ya, 0, xa, yb, 0);
      triangulo(xb, ya, 0, xb, yb, 0, xa, yb, 0);
    }
  }

  let maxElevacion = 0;
  for (const e of elevacion) if (e > maxElevacion) maxElevacion = e;

  return {
    superficie: { posiciones, indices, elevacion },
    cuerpo: { posiciones: cuerpo },
    anchoMm: p.anchoMm,
    altoMm: p.altoMm,
    grosorMm: base + maxElevacion * p.relieveMm,
  };
}

/**
 * Medidas en mm a partir del lado más largo, respetando la proporción de la imagen.
 * Devuelve null si la imagen es tan alargada que su lado corto no alcanza el mínimo.
 */
export function medidas(columnas: number, filas: number, ladoMayorMm: number): { anchoMm: number; altoMm: number } | null {
  const proporcion = Math.min(columnas, filas) / Math.max(columnas, filas);
  const ladoMenor = Math.round(ladoMayorMm * proporcion);
  if (ladoMenor < LADO_MIN_MM) return null;
  return columnas >= filas ? { anchoMm: ladoMayorMm, altoMm: ladoMenor } : { anchoMm: ladoMenor, altoMm: ladoMayorMm };
}

/** El lado mayor más pequeño con el que el lado corto aún llega al mínimo imprimible. */
export function ladoMayorMinimo(columnas: number, filas: number): number {
  const proporcion = Math.min(columnas, filas) / Math.max(columnas, filas);
  return Math.max(LADO_MIN_MM, Math.ceil((LADO_MIN_MM - 0.5) / proporcion));
}
