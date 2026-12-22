"use client";

import Image from "next/image";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Aviso, Boton, CampoSelect, CampoTexto } from "@telar/ui";
import { errorMessage, type Schema } from "@telar/api-client";
import { api } from "@/lib/api-browser";
import { useSesion } from "@/lib/sesion";
import { Cabecera, FiltroSelect, Insignia, Paginador, Tabla, fecha, useFiltros } from "@/components/base";
import { ConPermiso } from "@/components/marco";

type Solicitud = Schema<"PrintQuoteResponse">;
type Estado = Solicitud["status"];
type Modo = Solicitud["mode"];

const ESTADOS: Record<Estado, string> = { NEW: "Nueva", IN_PROGRESS: "En contacto", QUOTED: "Cotizada", CLOSED: "Cerrada" };
const TONOS: Record<Estado, "ambar" | "verde" | "neutro" | "lleno"> = { NEW: "ambar", IN_PROGRESS: "verde", QUOTED: "lleno", CLOSED: "neutro" };
const MODOS: Record<Modo, string> = { LITHOPHANE: "Litofanía", RELIEF: "Relieve", SILHOUETTE: "Silueta", FIGURINE: "Figura 3D" };
const MATERIALES: Record<Solicitud["material"], string> = { PLA: "PLA", PETG: "PETG", RESIN: "Resina" };

const mm = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1 });

/** Una placa trae ancho, relieve y base; una figura, solo su altura (el resto sale del diseño). */
const medidaCorta = (s: Solicitud) => (s.widthMm === null ? `${s.heightMm} mm de alto` : `${s.widthMm} × ${s.heightMm} mm`);

function medidaCompleta(s: Solicitud): string {
  if (s.widthMm === null || s.depthMm === null || s.baseMm === null) return `Figura de ${s.heightMm} mm de alto (aproximada, a definir con el diseño)`;
  return `${s.widthMm} × ${s.heightMm} mm · relieve de ${mm(s.depthMm)} mm sobre una base de ${mm(s.baseMm)} mm (${mm(s.baseMm + s.depthMm)} mm en total)`;
}
const POR_PAGINA = 25;

export default function Impresiones() {
  return (
    <ConPermiso permiso="quotes:read">
      <Pantalla />
    </ConPermiso>
  );
}

function Pantalla() {
  const qc = useQueryClient();
  const { valores: f, pagina, poner } = useFiltros(["estado", "modo"] as const);
  const [abierta, setAbierta] = useState<Solicitud | null>(null);
  const lista = useQuery({
    queryKey: ["impresiones", f.estado, f.modo, pagina],
    queryFn: async () =>
      (
        await api.GET("/api/v1/admin/print-quotes", {
          params: {
            query: {
              page: pagina,
              pageSize: POR_PAGINA,
              status: (f.estado || undefined) as Estado | undefined,
              mode: (f.modo || undefined) as Modo | undefined,
            },
          },
        })
      ).data,
  });

  return (
    <>
      <Cabecera titulo="Impresión 3D">
        <div className="barra-filtros">
          <FiltroSelect etiqueta="Estado" valor={f.estado} opciones={Object.entries(ESTADOS)} onCambio={(estado) => poner({ estado })} />
          <FiltroSelect etiqueta="Pieza" valor={f.modo} opciones={Object.entries(MODOS)} onCambio={(modo) => poner({ modo })} />
        </div>
      </Cabecera>
      <div className="rejilla-edicion">
        <div className="grupo-campos">
          <Tabla
            cargando={lista.isPending}
            error={lista.error}
            filas={lista.data?.items}
            clave={(s) => s.id}
            vacio="No hay solicitudes con estos filtros."
            columnas={[
              {
                titulo: "Quién",
                celda: (s) => (
                  <button
                    type="button"
                    className="boton boton-texto"
                    style={{ display: "block", textAlign: "left", fontWeight: s.status === "NEW" ? 700 : 400 }}
                    onClick={() => setAbierta(s)}
                  >
                    {s.name}
                    <span className="celda-secundaria">{MODOS[s.mode]}</span>
                  </button>
                ),
              },
              { titulo: "Medidas", celda: medidaCorta },
              { titulo: "Cantidad", clase: "num", celda: (s) => s.quantity },
              { titulo: "Recibida", celda: (s) => fecha(s.createdAt, true) },
              { titulo: "Estado", celda: (s) => <Insignia tono={TONOS[s.status]}>{ESTADOS[s.status]}</Insignia> },
            ]}
          />
          <Paginador pagina={pagina} total={lista.data?.total ?? 0} porPagina={POR_PAGINA} onCambio={(p) => poner({ pagina: String(p) })} />
        </div>
        {abierta ? (
          <Detalle
            key={`${abierta.id}:${abierta.updatedAt}`}
            solicitud={abierta}
            onCerrar={() => setAbierta(null)}
            onGuardada={async (s) => {
              setAbierta(s);
              await qc.invalidateQueries({ queryKey: ["impresiones"] });
            }}
          />
        ) : null}
      </div>
    </>
  );
}

function Detalle({ solicitud: s, onCerrar, onGuardada }: { solicitud: Solicitud; onCerrar: () => void; onGuardada: (s: Solicitud) => Promise<void> }) {
  const { puede } = useSesion();
  const editable = puede("quotes:manage");
  const [estado, setEstado] = useState<Estado>(s.status);
  const [notas, setNotas] = useState(s.adminNotes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const celular = s.phone.replace(/[^\d+]/g, "");
  const whatsapp = celular.replace(/\D/g, "");

  return (
    <section className="panel" aria-labelledby="t-impresion">
      <div className="panel-cabeza">
        <h2 id="t-impresion">
          {MODOS[s.mode]} · {s.quantity} {s.quantity === 1 ? "pieza" : "piezas"}
        </h2>
        <Boton variante="texto" onClick={onCerrar}>
          Cerrar
        </Boton>
      </div>
      {error ? <Aviso tono="error">{error}</Aviso> : null}

      <div className="foto-admin" style={{ maxWidth: 320 }}>
        <div className="marco-foto" style={{ aspectRatio: s.widthMm === null ? "4 / 3" : `${s.widthMm} / ${s.heightMm}` }}>
          <Image src={s.imageUrl} alt={`Imagen que envió ${s.name}`} fill sizes="320px" style={{ objectFit: "contain" }} />
        </div>
      </div>
      <p>
        <a href={s.imageUrl} target="_blank" rel="noopener noreferrer" download>
          Abrir la imagen original
        </a>
      </p>

      <dl className="definiciones">
        <dt>Pieza</dt>
        <dd>
          {MODOS[s.mode]}
          {s.invert ? " · tonos invertidos (lo claro sube)" : ""}
        </dd>
        <dt>Medidas</dt>
        <dd>{medidaCompleta(s)}</dd>
        <dt>Material</dt>
        <dd>
          {MATERIALES[s.material]} ·{" "}
          <span
            aria-hidden="true"
            style={{
              display: "inline-block",
              width: 14,
              height: 14,
              verticalAlign: "middle",
              background: s.color,
              boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.3)",
            }}
          />{" "}
          {s.color}
        </dd>
        <dt>Nombre</dt>
        <dd>{s.name}</dd>
        <dt>Celular</dt>
        <dd>
          <a href={`tel:${celular}`}>{s.phone}</a>
          {whatsapp.length >= 10 ? (
            <>
              {" · "}
              <a href={`https://wa.me/${whatsapp.length === 10 ? `57${whatsapp}` : whatsapp}`} target="_blank" rel="noopener noreferrer">
                WhatsApp
              </a>
            </>
          ) : null}
        </dd>
        <dt>Correo</dt>
        <dd>
          <a href={`mailto:${s.email}?subject=${encodeURIComponent("Tu impresión 3D en Casa Carrillo")}`}>{s.email}</a>
        </dd>
        <dt>Recibida</dt>
        <dd>{fecha(s.createdAt, true)}</dd>
      </dl>
      {s.message ? <p className="bloque-texto">{s.message}</p> : null}

      {editable ? (
        <form
          className="grupo-campos"
          onSubmit={async (e) => {
            e.preventDefault();
            setEnviando(true);
            setError(null);
            try {
              const { data } = await api.PATCH("/api/v1/admin/print-quotes/{id}", {
                params: { path: { id: s.id } },
                body: { status: estado, adminNotes: notas.trim() || null },
              });
              if (data) await onGuardada(data);
            } catch (err) {
              setError(errorMessage(err));
            } finally {
              setEnviando(false);
            }
          }}
        >
          <CampoSelect etiqueta="Estado" value={estado} onChange={(e) => setEstado(e.target.value as Estado)}>
            {Object.entries(ESTADOS).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </CampoSelect>
          <CampoTexto
            etiqueta="Notas internas"
            rows={4}
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            maxLength={2000}
            ayuda="Solo las ve el equipo: valor cotizado, gramos y horas de impresión, cuándo volver a llamar."
          />
          <Boton type="submit" variante="verde" cargando={enviando}>
            Guardar
          </Boton>
        </form>
      ) : (
        <p className="campo-ayuda">
          Estado: {ESTADOS[s.status]}
          {s.adminNotes ? ` · Notas: ${s.adminNotes}` : ""}
        </p>
      )}
    </section>
  );
}
