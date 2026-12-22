import { describe, expect, it } from "vitest";
import { LADO_MIN_MM, ladoMayorMinimo, medidas } from "./medidas";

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

  it("una imagen cuadrada admite el mínimo exacto", () => {
    expect(ladoMayorMinimo(500, 500)).toBe(LADO_MIN_MM);
  });
});
