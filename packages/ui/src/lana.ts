import type { CSSProperties } from "react";

/**
 * La lana de cada pieza (DESIGN.md › «The Wool Is the Color Rule»).
 *
 * El backend todavía no guarda el color de la lana, así que se deduce del nombre
 * ("Ruana de lana gris oveja" → oveja) y, si el nombre no lo dice, se elige una lana
 * fija a partir del id: la misma pieza siempre sale del mismo color. Cuando el panel
 * permita elegirla, este es el único sitio que hay que cambiar.
 */
export type Lana = "crudo" | "gris-claro" | "oveja" | "pardo" | "nogal" | "negro-lana";

const LANAS: Lana[] = ["crudo", "gris-claro", "oveja", "pardo", "nogal", "negro-lana"];

/** El orden importa: "negra natural" es negra, no cruda. */
const PISTAS: Array<[RegExp, Lana]> = [
  [/\bnegr[oa]s?\b|azabache/, "negro-lana"],
  [/nogal|nuez/, "nogal"],
  [/pard[oa]s?|cafe|marron|chocolate|canela/, "pardo"],
  [/gris claro|perla|plata/, "gris-claro"],
  [/gris|oveja|ceniza/, "oveja"],
  [/crud[oa]s?|blanc[oa]s?|marfil|algodon|natural|beige/, "crudo"],
];

/** Lanas claras: el texto que va encima se pinta en tinta, no en cal. */
const CLARAS = new Set<Lana>(["crudo", "gris-claro"]);

const sinTildes = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

function hash(texto: string): number {
  let h = 0;
  for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function lanaDe(pieza: { id: string; name: string }): Lana {
  const nombre = sinTildes(pieza.name);
  for (const [pista, lana] of PISTAS) if (pista.test(nombre)) return lana;
  return LANAS[hash(pieza.id) % LANAS.length] ?? "oveja";
}

/** Segunda lana para la trama de una hamaca: la siguiente de la paleta que contraste. */
function segundaLana(lana: Lana): Lana {
  return CLARAS.has(lana) ? "nogal" : "crudo";
}

export const esHamaca = (pieza: { name: string }) => /hamaca|chinchorro/.test(sinTildes(pieza.name));
export const esRuana = (pieza: { name: string }) => /ruana|poncho|chal|ruanita/.test(sinTildes(pieza.name));

/** Variables CSS para pintar una superficie con la lana de la pieza. */
export function estiloLana(pieza: { id: string; name: string }): CSSProperties {
  const lana = lanaDe(pieza);
  return {
    "--lana": `var(--${lana})`,
    "--lana-2": `var(--${segundaLana(lana)})`,
    "--letra": CLARAS.has(lana) ? "var(--color-tinta)" : "var(--color-cal)",
  } as CSSProperties;
}

/** Lana fija para superficies sin pieza (categorías, actividades): por posición. */
export function estiloLanaIndice(i: number): CSSProperties {
  const lana = LANAS[(i + 3) % LANAS.length] ?? "pardo";
  return {
    "--lana": `var(--${lana})`,
    "--letra": CLARAS.has(lana) ? "var(--color-tinta)" : "var(--color-cal)",
  } as CSSProperties;
}
