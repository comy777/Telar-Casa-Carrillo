"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Boton, cx } from "@telar/ui";
import { Escena } from "./escena";
import { construirMalla, type MapaTonos, type Parametros } from "./relieve";

interface Props {
  mapa: MapaTonos;
  parametros: Parametros;
  color: string;
  /** Lo que dice la vista a un lector de pantalla, p. ej. «Litofanía de 120 × 90 mm». */
  descripcion: string;
}

/** Se pregunta una vez por pestaña: crear contextos WebGL de prueba cuesta. */
let webgl: boolean | undefined;
function hayWebgl(): boolean {
  webgl ??= (() => {
    const prueba = document.createElement("canvas");
    const contexto = prueba.getContext("webgl2") ?? prueba.getContext("webgl");
    // Suelta el contexto de prueba: el navegador permite pocos a la vez.
    contexto?.getExtension("WEBGL_lose_context")?.loseContext();
    return contexto !== null;
  })();
  return webgl;
}
const sinSuscripcion = () => () => undefined;

const mm = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1 });

/**
 * Vista 3D en tiempo real. Se carga aparte (Three.js pesa) y solo en el navegador.
 * Los ajustes llegan diferidos: mover un deslizador nunca se traba esperando la malla.
 */
export default function Visor3D({ mapa, parametros, color, descripcion }: Props) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const escena = useRef<Escena | null>(null);
  // En el servidor se supone que sí: el aviso solo aparece en un navegador que de verdad no puede.
  const conWebgl = useSyncExternalStore(sinSuscripcion, hayWebgl, () => true);
  const [contraluz, setContraluz] = useState(false);
  const p = useDeferredValue(parametros);
  const tono = useDeferredValue(color);
  const esLitofania = p.modo === "LITHOPHANE";

  useEffect(() => {
    const canvas = lienzo.current;
    if (!canvas) return;
    const creada = new Escena(canvas);
    escena.current = creada;
    const observador = new ResizeObserver(([entrada]) => {
      if (entrada) creada.ajustarTamano(entrada.contentRect.width, entrada.contentRect.height);
    });
    observador.observe(canvas);
    return () => {
      observador.disconnect();
      creada.destruir();
      escena.current = null;
    };
  }, [conWebgl]);

  const malla = useMemo(
    () =>
      construirMalla(mapa, {
        modo: p.modo,
        anchoMm: p.anchoMm,
        altoMm: p.altoMm,
        relieveMm: p.relieveMm,
        invertir: p.invertir,
      }),
    [mapa, p.modo, p.anchoMm, p.altoMm, p.relieveMm, p.invertir],
  );

  useEffect(() => {
    escena.current?.mostrar(malla, tono, contraluz && esLitofania);
  }, [malla, tono, contraluz, esLitofania]);

  // Una imagen nueva vuelve a la vista de frente.
  useEffect(() => {
    escena.current?.encuadrar();
  }, [mapa]);

  if (!conWebgl) {
    return (
      <div className="visor visor-sin-3d" role="status">
        <p>Tu navegador no puede mostrar la vista 3D, pero igual puedes enviar la solicitud: la familia revisa la imagen y te cuenta cómo queda.</p>
      </div>
    );
  }

  return (
    <figure className={cx("visor", contraluz && esLitofania && "visor-contraluz")}>
      <canvas
        ref={lienzo}
        role="img"
        aria-label={`Vista 3D: ${descripcion}. Usa las flechas para girarla.`}
        tabIndex={0}
        onKeyDown={(e) => {
          if (escena.current?.girarConTecla(e.key)) e.preventDefault();
        }}
      />
      <figcaption className="visor-barra">
        <span className="visor-medidas">
          {mm(malla.anchoMm)} × {mm(malla.altoMm)} × {mm(malla.grosorMm)} mm
        </span>
        <span className="visor-acciones">
          {esLitofania ? (
            <Boton variante="claro" aria-pressed={contraluz} onClick={() => setContraluz((v) => !v)}>
              {contraluz ? "Apagar la luz" : "Ver a contraluz"}
            </Boton>
          ) : null}
          <Boton variante="texto" onClick={() => escena.current?.encuadrar()}>
            Centrar
          </Boton>
        </span>
      </figcaption>
    </figure>
  );
}
