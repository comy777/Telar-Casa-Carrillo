"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

/**
 * Foto de una pieza sobre su lana (DESIGN.md › Photo placeholders). Si no hay foto, o la
 * foto no carga, queda la lana a la vista con el rótulo «[Foto real: …]» en vez de un ícono
 * de imagen rota. Sin `rotulo` (bandas, muestras, miniaturas) solo queda la lana.
 */
export function FotoLana({
  src,
  rotulo,
  alt,
  ...props
}: Omit<ImageProps, "src" | "onError"> & { src?: string | null; rotulo?: string }) {
  // Se guarda qué src falló: si cambia la foto (otra variante), se vuelve a intentar.
  const [fallo, setFallo] = useState<string | null>(null);
  if (!src || fallo === src) {
    return rotulo ? <span className="marca-foto">[Foto real: {rotulo}]</span> : null;
  }
  return <Image src={src} alt={alt} {...props} onError={() => setFallo(src)} />;
}
