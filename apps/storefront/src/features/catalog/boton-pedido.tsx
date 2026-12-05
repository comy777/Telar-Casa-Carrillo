"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { claseBoton, formatoPesos } from "@telar/ui";
import type { PedidoDirecto } from "@/lib/pedido-directo";

/** La acción almagre de la tabla. */
export function BotonPedido({ pedido, conNota = true }: { pedido: PedidoDirecto; conNota?: boolean }) {
  const enlace = pedido.externo ? (
    <a className={claseBoton("accion")} href={pedido.href} target="_blank" rel="noopener noreferrer">
      {pedido.texto}
      <span className="sr"> (se abre en una pestaña nueva)</span>
    </a>
  ) : (
    <Link className={claseBoton("accion")} href={pedido.href}>
      {pedido.texto}
    </Link>
  );
  return (
    <div className="pedido-directo">
      {enlace}
      {conNota ? <p className="nota">{pedido.nota}</p> : null}
    </div>
  );
}

/**
 * En el teléfono, cuando la tabla sale de la vista al bajar por la ficha, la acción queda
 * a mano en una barra fija abajo. Se oculta mientras el botón de la tabla está a la vista.
 */
export function BarraPedido({ pedido, precio, nombre }: { pedido: PedidoDirecto; precio: number | null; nombre: string }) {
  const centinela = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const ancla = centinela.current;
    if (!ancla || !("IntersectionObserver" in window)) return;
    const obs = new IntersectionObserver(([e]) => {
      // Solo cuando el botón de la tabla ya quedó arriba (no antes de llegar a él).
      if (e) setVisible(!e.isIntersecting && e.boundingClientRect.top < 0);
    });
    obs.observe(ancla);
    return () => obs.disconnect();
  }, []);

  return (
    <>
      <span ref={centinela} aria-hidden="true" />
      <div className="barra-pedido" data-visible={visible || undefined} aria-hidden={!visible || undefined} inert={!visible}>
        <div>
          <strong>{nombre}</strong>
          {precio !== null ? <span>{formatoPesos(precio)}</span> : null}
        </div>
        <BotonPedido pedido={pedido} conNota={false} />
      </div>
    </>
  );
}
