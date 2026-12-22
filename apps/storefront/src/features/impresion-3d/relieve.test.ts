import { describe, expect, it } from "vitest";
import { BASE_MM, construirMalla, elevaciones, ladoMayorMinimo, mapaDesdePixeles, medidas, suavizar, type MapaTonos, type Parametros } from "./relieve";

const mapa = (columnas: number, filas: number, luz: number[]): MapaTonos => ({
  columnas,
  filas,
  luz: Float32Array.from(luz),
});

/** Todos los triángulos de la malla como ternas de puntos [x, y, z]. */
function triangulos(m: ReturnType<typeof construirMalla>): number[][][] {
  const { posiciones, indices } = m.superficie;
  const punto = (k: number) => [posiciones[k * 3]!, posiciones[k * 3 + 1]!, posiciones[k * 3 + 2]!];
  const salida: number[][][] = [];
  for (let t = 0; t < indices.length; t += 3) salida.push([punto(indices[t]!), punto(indices[t + 1]!), punto(indices[t + 2]!)]);
  const c = m.cuerpo.posiciones;
  for (let t = 0; t < c.length; t += 9) salida.push([0, 3, 6].map((o) => [c[t + o]!, c[t + o + 1]!, c[t + o + 2]!]));
  return salida;
}

/** Volumen con signo (teorema de la divergencia): positivo si las caras miran hacia afuera. */
function volumen(tris: number[][][]): number {
  return tris.reduce((v, [a, b, c]) => {
    const [ax, ay, az] = a!;
    const [bx, by, bz] = b!;
    const [cx, cy, cz] = c!;
    return v + (ax! * (by! * cz! - bz! * cy!) - ay! * (bx! * cz! - bz! * cx!) + az! * (bx! * cy! - by! * cx!)) / 6;
  }, 0);
}

/** Cerrada y bien orientada: cada arista dirigida aparece una vez y su opuesta también. */
function esCerrada(tris: number[][][]): boolean {
  const clave = (p: number[]) => p.map((n) => n.toFixed(4)).join(",");
  const aristas = new Map<string, number>();
  for (const t of tris) {
    for (let i = 0; i < 3; i++) {
      const arista = `${clave(t[i]!)}>${clave(t[(i + 1) % 3]!)}`;
      aristas.set(arista, (aristas.get(arista) ?? 0) + 1);
    }
  }
  for (const [arista, veces] of aristas) {
    const [a, b] = arista.split(">");
    if (veces !== 1 || aristas.get(`${b}>${a}`) !== 1) return false;
  }
  return true;
}

const plano: Parametros = {
  modo: "RELIEF",
  anchoMm: 100,
  altoMm: 50,
  relieveMm: 3,
  invertir: false,
};

describe("mapaDesdePixeles", () => {
  it("convierte a luminancia y trata lo transparente como blanco", () => {
    const pixeles = Uint8ClampedArray.from([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0, 255, 0, 0, 255]);
    const { luz } = mapaDesdePixeles(pixeles, 2, 2);
    expect(Array.from(luz).map((v) => Number(v.toFixed(3)))).toEqual([0, 1, 1, 0.213]);
  });

  it("rechaza un tamaño que no coincide", () => {
    expect(() => mapaDesdePixeles(new Uint8ClampedArray(12), 2, 2)).toThrow();
  });
});

describe("elevaciones", () => {
  const m = mapa(3, 1, [0, 0.4, 1]);

  it("lo oscuro sube; invertido, lo claro", () => {
    expect(Array.from(elevaciones(m, "RELIEF", false)).map((v) => Number(v.toFixed(2)))).toEqual([1, 0.6, 0]);
    expect(Array.from(elevaciones(m, "RELIEF", true)).map((v) => Number(v.toFixed(2)))).toEqual([0, 0.4, 1]);
  });

  it("la silueta solo tiene dos alturas", () => {
    expect(Array.from(elevaciones(m, "SILHOUETTE", false))).toEqual([1, 1, 0]);
  });
});

describe("suavizar", () => {
  it("promedia con los vecinos y conserva un mapa uniforme", () => {
    expect(Array.from(suavizar(mapa(3, 3, Array(9).fill(0.5))).luz)).toEqual(Array(9).fill(0.5));
    const punto = suavizar(mapa(3, 3, [1, 1, 1, 1, 0, 1, 1, 1, 1]));
    expect(punto.luz[4]).toBeCloseTo(8 / 9);
    expect(punto.luz[0]).toBeCloseTo(3 / 4);
  });
});

describe("construirMalla", () => {
  it("una imagen blanca es solo la base: un bloque cerrado con el volumen exacto", () => {
    const malla = construirMalla(mapa(4, 3, Array(12).fill(1)), plano);
    const tris = triangulos(malla);
    expect(esCerrada(tris)).toBe(true);
    expect(volumen(tris)).toBeCloseTo(100 * 50 * BASE_MM.RELIEF, 3);
    expect(malla.grosorMm).toBe(BASE_MM.RELIEF);
  });

  it("con relieve sigue cerrada, con volumen positivo y el grosor esperado", () => {
    const luz = Array.from({ length: 25 }, (_, i) => ((i * 7) % 11) / 10);
    for (const modo of ["LITHOPHANE", "RELIEF", "SILHOUETTE"] as const) {
      const malla = construirMalla(mapa(5, 5, luz), { ...plano, modo });
      const tris = triangulos(malla);
      expect(esCerrada(tris)).toBe(true);
      expect(volumen(tris)).toBeGreaterThan(100 * 50 * BASE_MM[modo]);
      expect(malla.grosorMm).toBeCloseTo(BASE_MM[modo] + plano.relieveMm);
    }
  });

  it("mide lo pedido y queda centrada", () => {
    const { posiciones } = construirMalla(mapa(2, 2, [1, 1, 1, 1]), plano).superficie;
    expect(Array.from(posiciones.filter((_, i) => i % 3 === 0))).toEqual([-50, 50, -50, 50]);
    expect(Array.from(posiciones.filter((_, i) => i % 3 === 1))).toEqual([25, 25, -25, -25]);
  });
});

describe("medidas", () => {
  it("respeta la proporción a partir del lado mayor", () => {
    expect(medidas(400, 300, 120)).toEqual({ anchoMm: 120, altoMm: 90 });
    expect(medidas(300, 400, 120)).toEqual({ anchoMm: 90, altoMm: 120 });
  });

  it("no acepta un lado corto por debajo del mínimo", () => {
    expect(medidas(1000, 100, 150)).toBeNull();
    const minimo = ladoMayorMinimo(1000, 100);
    expect(medidas(1000, 100, minimo)).not.toBeNull();
    expect(medidas(1000, 100, minimo - 1)).toBeNull();
  });
});
