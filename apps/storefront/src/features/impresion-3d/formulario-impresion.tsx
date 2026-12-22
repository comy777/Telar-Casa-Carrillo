"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toApiError, type Schema } from "@telar/api-client";
import { Aviso, Boton, Campo, CampoSelect, CampoTexto, Casilla, cx } from "@telar/ui";
import { API_URL } from "@/lib/env";
import { aplicarErrorApi } from "@/lib/formularios";
import { ImagenNoValida, leerImagen, TIPOS_IMAGEN, type ImagenLeida } from "./imagen";
import { LADO_MAX_MM, LADO_MIN_MM, ladoMayorMinimo, medidas, type ModoPlaca } from "./relieve";

const Visor3D = dynamic(() => import("./visor-3d"), {
  ssr: false,
  loading: () => (
    <div className="visor visor-cargando" aria-busy="true">
      <span>Preparando la vista 3D…</span>
    </div>
  ),
});

type Modo = Schema<"PrintMode">;
type Material = Schema<"PrintMaterial">;
type Envio = Omit<Schema<"CreatePrintQuoteDto">, "file">;

/** Las placas llevan relieve y se ven en 3D al instante; la figura la diseña la familia (relieve: null). */
const MODOS: Array<{
  valor: Modo;
  titulo: string;
  texto: string;
  relieve: { inicial: number; max: number } | null;
}> = [
  {
    valor: "LITHOPHANE",
    titulo: "Litofanía",
    texto: "Una lámina que revela la foto al ponerla frente a la luz. Ideal para retratos.",
    relieve: { inicial: 2.2, max: 4 },
  },
  {
    valor: "RELIEF",
    titulo: "Relieve",
    texto: "Los tonos de la imagen se vuelven alturas, como un grabado.",
    relieve: { inicial: 3, max: 10 },
  },
  {
    valor: "SILHOUETTE",
    titulo: "Silueta",
    texto: "Solo la forma, a dos alturas. Para logos, firmas y dibujos de líneas.",
    relieve: { inicial: 2, max: 10 },
  },
  {
    valor: "FIGURINE",
    titulo: "Figura 3D",
    texto: "Una figurilla del personaje de tu imagen. La familia diseña el modelo y te lo presenta.",
    relieve: null,
  },
];
const modoDe = (valor: Modo) => MODOS.find((m) => m.valor === valor)!;
const esPlaca = (modo: Modo): modo is ModoPlaca => modo !== "FIGURINE";

const MENSAJE_FIGURA = "Pronto nos contactaremos contigo para presentarte el diseño 3D y el costo.";

const MATERIALES: Array<{ valor: Material; texto: string }> = [
  { valor: "PLA", texto: "PLA: rígido y económico, el de las litofanías" },
  { valor: "PETG", texto: "PETG: más resistente a golpes y al sol" },
  { valor: "RESIN", texto: "Resina: detalle fino y superficie lisa" },
];

const COLORES = [
  { valor: "#f5f3ee", nombre: "Blanco" },
  { valor: "#d9d2c3", nombre: "Crudo" },
  { valor: "#a39e95", nombre: "Gris" },
  { valor: "#262220", nombre: "Negro" },
  { valor: "#1e5a3c", nombre: "Verde" },
  { valor: "#9e2b25", nombre: "Almagre" },
];

const LADO_INICIAL_MM = 120;
const ALTURA_FIGURA_INICIAL_MM = 150;
const RELIEVE_MIN_MM = 0.5;

const esquema = z.object({
  mode: z.enum(["LITHOPHANE", "RELIEF", "SILHOUETTE", "FIGURINE"]),
  material: z.enum(["PLA", "PETG", "RESIN"]),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, "Elige un color"),
  ladoMm: z.number({ message: "Escribe la medida en milímetros" }).int("Usa milímetros enteros").max(LADO_MAX_MM, `Hasta ${LADO_MAX_MM} mm`),
  relieveMm: z.number().min(RELIEVE_MIN_MM).max(10),
  alturaFiguraMm: z.number().int().min(LADO_MIN_MM).max(LADO_MAX_MM),
  invert: z.boolean(),
  quantity: z.number({ message: "¿Cuántas piezas?" }).int("Escribe un número entero").min(1, "Al menos una").max(100, "Hasta 100; para más, escríbenos"),
  name: z.string().trim().min(2, "Escribe tu nombre").max(120),
  email: z.string().trim().email("Escribe un correo válido"),
  phone: z.string().trim().min(7, "Escribe un celular para llamarte").max(30),
  message: z.string().trim().max(2000).optional(),
  acceptPrivacy: z.literal(true, {
    message: "Debes aceptar el tratamiento de datos",
  }),
});
type Datos = z.infer<typeof esquema>;

const CAMPOS = ["name", "email", "phone", "quantity", "message", "color"] as const;

const VALORES_INICIALES: Partial<Datos> = {
  mode: "LITHOPHANE",
  material: "PLA",
  color: COLORES[0]!.valor,
  ladoMm: LADO_INICIAL_MM,
  relieveMm: modoDe("LITHOPHANE").relieve!.inicial,
  alturaFiguraMm: ALTURA_FIGURA_INICIAL_MM,
  invert: false,
  quantity: 1,
};

interface Imagen extends ImagenLeida {
  archivo: File;
  /** URL local (blob:) para la miniatura; se libera al cambiar de imagen. */
  vista: string;
}

const mm = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1 });

export function FormularioImpresion() {
  const [imagen, setImagen] = useState<Imagen | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [errorImagen, setErrorImagen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviada, setEnviada] = useState<{ nombre: string; figura: boolean } | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError: setCampo,
    reset,
    formState,
  } = useForm<Datos>({
    resolver: zodResolver(esquema),
    defaultValues: VALORES_INICIALES,
  });
  const [modo, color, ladoMm, relieveMm, invertir, alturaFiguraMm] = useWatch({
    control,
    name: ["mode", "color", "ladoMm", "relieveMm", "invert", "alturaFiguraMm"],
  });
  const e = formState.errors;

  useEffect(() => {
    if (!imagen) return;
    return () => URL.revokeObjectURL(imagen.vista);
  }, [imagen]);

  async function elegirArchivo(archivo: File | undefined) {
    if (!archivo) return;
    setErrorImagen(null);
    setLeyendo(true);
    try {
      const leida = await leerImagen(archivo);
      const minimo = ladoMayorMinimo(leida.anchoPx, leida.altoPx);
      if (minimo > LADO_MAX_MM) throw new ImagenNoValida("La imagen es demasiado alargada para imprimirla. Recórtala un poco y vuelve a subirla.");
      setImagen({ ...leida, archivo, vista: URL.createObjectURL(archivo) });
      setValue("ladoMm", Math.min(LADO_MAX_MM, Math.max(minimo, ladoMm ?? LADO_INICIAL_MM)));
    } catch (err) {
      setErrorImagen(err instanceof ImagenNoValida ? err.message : "No pudimos leer esa imagen. Prueba con otra.");
    } finally {
      setLeyendo(false);
    }
  }

  if (enviada) {
    return (
      <div className="boleta-ok" role="status" tabIndex={-1} ref={(el) => el?.focus()}>
        <h3>Recibimos tu solicitud</h3>
        <p>
          {enviada.figura
            ? `${enviada.nombre}, ya le llegó a la familia tu imagen. ${MENSAJE_FIGURA}`
            : `${enviada.nombre}, ya le llegó a la familia tu imagen con los detalles de la pieza. Te enviamos una copia al correo y te contactamos al celular que dejaste con la cotización.`}
        </p>
        <Boton
          variante="claro"
          onClick={() => {
            reset(VALORES_INICIALES);
            setImagen(null);
            setEnviada(null);
          }}
        >
          Cotizar otra pieza
        </Boton>
      </div>
    );
  }

  const minimo = imagen ? ladoMayorMinimo(imagen.anchoPx, imagen.altoPx) : LADO_INICIAL_MM;
  const lado = Number.isFinite(ladoMm) ? Math.min(LADO_MAX_MM, Math.max(minimo, ladoMm)) : minimo;
  const medida = imagen ? medidas(imagen.anchoPx, imagen.altoPx, lado) : null;
  const relieve = modoDe(modo).relieve;
  const placa = esPlaca(modo);

  return (
    <form
      className="impresion"
      noValidate
      onSubmit={handleSubmit(async (d) => {
        setError(null);
        if (!imagen || !medida) {
          setErrorImagen("Sube la imagen que quieres imprimir.");
          return;
        }
        // La figura solo lleva su altura: el ancho, el relieve y la inversión salen del diseño.
        const pieza: Pick<Envio, "widthMm" | "heightMm" | "depthMm" | "invert"> = esPlaca(d.mode)
          ? { widthMm: medida.anchoMm, heightMm: medida.altoMm, depthMm: d.relieveMm, invert: d.invert }
          : { heightMm: d.alturaFiguraMm, invert: false };
        const envio: Envio = {
          name: d.name,
          email: d.email,
          phone: d.phone,
          mode: d.mode,
          material: d.material,
          color: d.color.toLowerCase(),
          ...pieza,
          quantity: d.quantity,
          ...(d.message ? { message: d.message } : {}),
          acceptPrivacy: true,
        };
        const datos = new FormData();
        for (const [clave, valor] of Object.entries(envio)) datos.append(clave, String(valor));
        datos.append("file", imagen.archivo);
        try {
          const res = await fetch(`${API_URL}/api/v1/printing/quotes`, {
            method: "POST",
            body: datos,
          });
          if (!res.ok) throw await toApiError(res);
          setEnviada({ nombre: d.name.split(" ")[0] ?? d.name, figura: !esPlaca(d.mode) });
        } catch (err) {
          setError(aplicarErrorApi(err, setCampo, [...CAMPOS], "No pudimos enviar tu solicitud. Intenta de nuevo en un momento."));
        }
      })}
    >
      <div className="impresion-vista">
        {imagen && !placa ? (
          <figure className="visor visor-figura">
            {/* eslint-disable-next-line @next/next/no-img-element -- imagen local (blob:) */}
            <img src={imagen.vista} alt="La imagen de la que la familia diseñará tu figura" />
            <figcaption className="visor-barra">
              <span className="visor-medidas">{mm(alturaFiguraMm)} mm de alto</span>
              <span>La familia diseña el modelo 3D a partir de esta imagen.</span>
            </figcaption>
          </figure>
        ) : null}
        {imagen && medida && placa ? (
          <Visor3D
            mapa={imagen.mapa}
            parametros={{
              modo,
              anchoMm: medida.anchoMm,
              altoMm: medida.altoMm,
              relieveMm,
              invertir,
            }}
            color={color}
            descripcion={`${modoDe(modo).titulo} de ${medida.anchoMm} × ${medida.altoMm} mm`}
          />
        ) : null}
        <CargaImagen imagen={imagen} leyendo={leyendo} error={errorImagen} onArchivo={elegirArchivo} />
      </div>

      <div className="impresion-ajustes formulario boleta">
        {error ? <Aviso tono="error">{error}</Aviso> : null}

        <fieldset className="tipos-cotizacion" disabled={!imagen}>
          <legend>¿Cómo quieres tu pieza?</legend>
          <div className="tipos">
            {MODOS.map((m) => (
              <label key={m.valor} className={cx("tipo", modo === m.valor && "elegido")}>
                <input
                  type="radio"
                  value={m.valor}
                  {...register("mode", {
                    onChange: () => {
                      if (m.relieve) setValue("relieveMm", m.relieve.inicial);
                    },
                  })}
                />
                <strong>{m.titulo}</strong>
                <span>{m.texto}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {placa ? null : (
          <fieldset className="grupo-ajustes" disabled={!imagen}>
            <legend>Medidas</legend>
            <Deslizador
              etiqueta="Altura de la figura"
              valor={alturaFiguraMm}
              texto={`${mm(alturaFiguraMm)} mm`}
              min={LADO_MIN_MM}
              max={LADO_MAX_MM}
              step={5}
              onCambio={(v) => setValue("alturaFiguraMm", v)}
              ayuda="Aproximada: el ancho y la pose los define el diseño."
            />
            <p className="campo-ayuda">{MENSAJE_FIGURA}</p>
          </fieldset>
        )}

        <fieldset className="grupo-ajustes" disabled={!imagen} hidden={!placa}>
          <legend>Medidas</legend>
          <Deslizador
            etiqueta="Lado más largo"
            valor={lado}
            texto={`${mm(lado)} mm`}
            min={minimo}
            max={LADO_MAX_MM}
            step={1}
            onCambio={(v) => setValue("ladoMm", v)}
            ayuda={medida ? `La pieza mide ${medida.anchoMm} × ${medida.altoMm} mm, en la proporción de tu imagen.` : "Sube una imagen para ver las medidas."}
          />
          <Deslizador
            etiqueta={modo === "LITHOPHANE" ? "Grosor de la imagen" : "Altura del relieve"}
            valor={relieveMm}
            texto={`${mm(relieveMm)} mm`}
            min={RELIEVE_MIN_MM}
            max={relieve?.max ?? 10}
            step={0.1}
            onCambio={(v) => setValue("relieveMm", v)}
            ayuda={
              modo === "LITHOPHANE" ? "Más grosor da más contraste a contraluz, pero deja pasar menos luz." : "Cuánto sobresale lo más alto sobre la base."
            }
          />
          <Casilla {...register("invert")}>{modo === "LITHOPHANE" ? "Invertir: lo claro queda grueso (negativo)" : "Invertir: lo claro queda arriba"}</Casilla>
        </fieldset>

        <fieldset className="grupo-ajustes" disabled={!imagen}>
          <legend>Material y color</legend>
          <CampoSelect etiqueta="Material" {...register("material")}>
            {MATERIALES.map((m) => (
              <option key={m.valor} value={m.valor}>
                {m.texto}
              </option>
            ))}
          </CampoSelect>
          <div className="colores" role="radiogroup" aria-label="Color">
            {COLORES.map((c) => (
              <label key={c.valor} className="color-muestra" title={c.nombre}>
                <input type="radio" value={c.valor} {...register("color")} />
                <span style={{ background: c.valor }} aria-hidden="true" />
                <span className="sr-only">{c.nombre}</span>
              </label>
            ))}
            <label className="color-otro">
              <input type="color" value={color} onChange={(ev) => setValue("color", ev.target.value, { shouldValidate: true })} />
              Otro color
            </label>
          </div>
          {modo === "LITHOPHANE" ? <p className="campo-ayuda">Las litofanías se ven mejor en blanco: el color tiñe la luz que las atraviesa.</p> : null}
          <Campo
            etiqueta="Cantidad"
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            {...register("quantity", { valueAsNumber: true })}
            error={e.quantity?.message}
            className="campo-corto"
          />
        </fieldset>

        <fieldset className="grupo-ajustes" disabled={!imagen}>
          <legend>Tus datos</legend>
          <div className="fila-2">
            <Campo etiqueta="Nombre" autoComplete="name" {...register("name")} error={e.name?.message} />
            <Campo etiqueta="Celular" type="tel" autoComplete="tel" {...register("phone")} error={e.phone?.message} />
          </div>
          <Campo etiqueta="Correo" type="email" autoComplete="email" {...register("email")} error={e.email?.message} />
          <CampoTexto
            etiqueta="¿Algo más que debamos saber? (opcional)"
            rows={3}
            placeholder="Para qué es la pieza, si va con base o con luz, para cuándo la necesitas…"
            {...register("message")}
            error={e.message?.message}
          />
          <Casilla {...register("acceptPrivacy")} error={e.acceptPrivacy?.message}>
            Acepto el <Link href="/tratamiento-de-datos">tratamiento de mis datos</Link> para que me envíen la cotización (Ley 1581 de 2012).
          </Casilla>
        </fieldset>

        <Boton type="submit" variante="accion" cargando={formState.isSubmitting} disabled={!imagen}>
          Pedir cotización
        </Boton>
        {!imagen ? <p className="campo-ayuda">Sube tu imagen para ajustar la pieza y pedir la cotización.</p> : null}
      </div>
    </form>
  );
}

/** Zona para elegir o soltar la imagen. Con imagen, muestra la miniatura y permite cambiarla. */
function CargaImagen({
  imagen,
  leyendo,
  error,
  onArchivo,
}: {
  imagen: Imagen | null;
  leyendo: boolean;
  error: string | null;
  onArchivo: (archivo: File | undefined) => void;
}) {
  const id = useId();
  const [encima, setEncima] = useState(false);

  return (
    <div
      className={cx("carga", imagen && "carga-lista", encima && "carga-encima")}
      onDragOver={(ev) => {
        ev.preventDefault();
        setEncima(true);
      }}
      onDragLeave={() => setEncima(false)}
      onDrop={(ev) => {
        ev.preventDefault();
        setEncima(false);
        onArchivo(ev.dataTransfer.files[0]);
      }}
    >
      {imagen ? (
        // Miniatura local (blob:), no pasa por el optimizador de imágenes de Next.
        // eslint-disable-next-line @next/next/no-img-element
        <img className="carga-miniatura" src={imagen.vista} alt="Tu imagen original" />
      ) : null}
      <div className="carga-texto">
        <label htmlFor={id} className="carga-boton">
          {leyendo ? "Leyendo la imagen…" : imagen ? "Cambiar imagen" : "Sube tu imagen"}
        </label>
        <input
          id={id}
          className="sr-only"
          type="file"
          accept={TIPOS_IMAGEN.join(",")}
          aria-describedby={`${id}-ayuda${error ? ` ${id}-error` : ""}`}
          disabled={leyendo}
          onChange={(ev) => {
            onArchivo(ev.target.files?.[0]);
            ev.target.value = "";
          }}
        />
        <span className="campo-ayuda" id={`${id}-ayuda`}>
          {imagen ? imagen.archivo.name : "O arrástrala aquí. JPG, PNG o WebP de hasta 5 MB. Se ve mejor con buen contraste."}
        </span>
        {error ? (
          <span className="campo-error" id={`${id}-error`} role="alert">
            {error}
          </span>
        ) : null}
      </div>
    </div>
  );
}

interface PropsDeslizador {
  etiqueta: string;
  valor: number;
  /** El valor ya formateado, junto a la etiqueta: «120 mm». */
  texto: string;
  min: number;
  max: number;
  step: number;
  onCambio: (valor: number) => void;
  ayuda?: string;
}

/** Deslizador controlado: el valor vive en el formulario y la vista 3D lo sigue al instante. */
function Deslizador({ etiqueta, valor, texto, onCambio, ayuda, ...limites }: PropsDeslizador) {
  const inputId = useId();
  return (
    <div className="campo deslizador">
      <label htmlFor={inputId}>
        {etiqueta} <output htmlFor={inputId}>{texto}</output>
      </label>
      <input
        id={inputId}
        type="range"
        value={valor}
        onChange={(e) => onCambio(e.target.valueAsNumber)}
        aria-valuetext={texto}
        aria-describedby={ayuda ? `${inputId}-ayuda` : undefined}
        {...limites}
      />
      {ayuda ? (
        <span className="campo-ayuda" id={`${inputId}-ayuda`}>
          {ayuda}
        </span>
      ) : null}
    </div>
  );
}
