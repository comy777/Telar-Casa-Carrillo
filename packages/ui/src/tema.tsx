"use client";

import { useSyncExternalStore } from "react";
import { Icono } from "./icons";
import { cx } from "./components";
import { CLAVE_TEMA as CLAVE } from "./tema-script";

/**
 * Tema claro / oscuro. Por defecto sigue al sistema (prefers-color-scheme); si la persona
 * elige uno, se guarda en localStorage y se marca en <html data-theme="…">.
 */
type Tema = "claro" | "oscuro";

function temaActual(): Tema {
  const marcado = document.documentElement.dataset.theme;
  if (marcado === "dark") return "oscuro";
  if (marcado === "light") return "claro";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "oscuro" : "claro";
}

/** El tema cambia si el sistema cambia o si alguien marca data-theme en <html>. */
function suscribir(avisar: () => void) {
  const consulta = window.matchMedia("(prefers-color-scheme: dark)");
  consulta.addEventListener("change", avisar);
  const obs = new MutationObserver(avisar);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => {
    consulta.removeEventListener("change", avisar);
    obs.disconnect();
  };
}

export function SelectorTema({ className }: { className?: string }) {
  // En el servidor no se sabe el tema (null): el ícono aparece al hidratar, sin desajuste.
  const tema = useSyncExternalStore<Tema | null>(suscribir, temaActual, () => null);
  const siguiente: Tema = tema === "oscuro" ? "claro" : "oscuro";
  return (
    <button
      type="button"
      className={cx("selector-tema", className)}
      aria-label={siguiente === "oscuro" ? "Usar tema oscuro" : "Usar tema claro"}
      title={siguiente === "oscuro" ? "Tema oscuro" : "Tema claro"}
      onClick={() => {
        document.documentElement.dataset.theme = siguiente === "oscuro" ? "dark" : "light";
        try {
          localStorage.setItem(CLAVE, siguiente);
        } catch {
          // Sin almacenamiento (modo privado): el cambio dura lo que dure la página.
        }
      }}
    >
      {tema ? <Icono nombre={tema === "oscuro" ? "sol" : "luna"} width={20} height={20} /> : null}
    </button>
  );
}
