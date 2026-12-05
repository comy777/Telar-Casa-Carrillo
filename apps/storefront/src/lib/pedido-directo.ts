import { SITE_URL } from "@/lib/env";

/**
 * Mientras el carrito está oculto, la acción de la tabla es pedir la pieza directo a la
 * familia: por WhatsApp si está configurado en Ajustes de la tienda, si no por el
 * formulario de contacto con el asunto ya escrito.
 */
export interface PedidoDirecto {
  href: string;
  externo: boolean;
  texto: string;
  nota: string;
}

export function pedidoDirecto({
  nombre,
  slug,
  agotada,
  whatsapp,
}: {
  nombre: string;
  slug: string;
  agotada: boolean;
  whatsapp: string | null | undefined;
}): PedidoDirecto {
  const numero = whatsapp?.replace(/[^\d]/g, "");
  const texto = agotada ? "Preguntar si la vuelven a tejer" : "Pedir esta pieza";
  if (numero) {
    const mensaje = agotada
      ? `Hola, vi «${nombre}» agotada en la tienda. ¿La van a volver a tejer? ${SITE_URL}/productos/${slug}`
      : `Hola, quiero pedir «${nombre}». ${SITE_URL}/productos/${slug}`;
    return {
      href: `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`,
      externo: true,
      texto,
      nota: "Se abre WhatsApp con tu mensaje listo para la familia.",
    };
  }
  return {
    href: `/contacto?pieza=${encodeURIComponent(slug)}`,
    externo: false,
    texto,
    nota: "Le escribes a la familia y te responde al correo.",
  };
}
