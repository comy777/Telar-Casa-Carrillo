/** Clave de localStorage donde se guarda el tema que eligió la persona. */
export const CLAVE_TEMA = "telar-tema";

/**
 * Script que va en <head> antes de pintar: aplica el tema guardado para que la página
 * no parpadee en claro al cargar. Sin dependencias, tolera localStorage bloqueado.
 * Vive fuera de tema.tsx porque los módulos "use client" no exportan valores al servidor.
 */
export const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem("${CLAVE_TEMA}");if(t==="claro"||t==="oscuro"){document.documentElement.dataset.theme=t==="oscuro"?"dark":"light";}}catch(e){}})();`;
