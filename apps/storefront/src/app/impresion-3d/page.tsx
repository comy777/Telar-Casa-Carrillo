import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Zocalo } from "@telar/ui";
import { FormularioImpresion } from "@/features/impresion-3d/formulario-impresion";
import { getNavigation } from "@/lib/content";
import { rutaActiva } from "@/lib/navegacion";

export const revalidate = 120;

export const metadata: Metadata = {
  title: "Impresión 3D",
  description:
    "Sube una imagen, elige medidas, material y color, y pide la cotización de tu pieza impresa: litofanías, relieves, siluetas y figuras 3D.",
  alternates: { canonical: "/impresion-3d" },
};

const PASOS = [
  {
    titulo: "Sube tu imagen",
    texto: "Una foto, un logo o un dibujo. Nada sale de tu equipo hasta que envías la solicitud.",
  },
  {
    titulo: "Elige tu pieza",
    texto: "El tipo de pieza, las medidas, el material y el color.",
  },
  {
    titulo: "Pide la cotización",
    texto: "La familia revisa el archivo y te responde con el valor y el tiempo de entrega.",
  },
];

export default async function Impresion3D() {
  if (!rutaActiva(await getNavigation(), "impresion-3d")) notFound();

  return (
    <main>
      <section className="impresion-portada" aria-labelledby="t-impresion">
        <div className="envoltura">
          <p className="migas">
            <Link href="/">Inicio</Link> / Impresión 3D
          </p>
          <h1 className="titulo-pagina" id="t-impresion">
            Tu imagen, impresa en 3D
          </h1>
          <p className="impresion-intro">
            Convierte una foto en una litofanía que se ilumina a contraluz, un logo en una placa con relieve, o un personaje en una figura.
          </p>
          <ol className="impresion-pasos">
            {PASOS.map((p, i) => (
              <li key={p.titulo}>
                <span className="impresion-paso-numero" aria-hidden="true">
                  {i + 1}
                </span>
                <strong>{p.titulo}</strong>
                <span>{p.texto}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <Zocalo />

      <section className="seccion impresion-taller" aria-label="Diseña tu pieza">
        <div className="envoltura">
          <FormularioImpresion />
        </div>
      </section>
    </main>
  );
}
