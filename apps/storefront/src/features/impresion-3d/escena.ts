/**
 * La escena 3D del visor, imperativa y sin React: cámara, luces, controles y la pieza.
 * Pinta solo cuando algo cambia (girar, cambiar un ajuste, redimensionar): sin bucle de
 * animación, así no gasta batería en un celular mientras nadie la toca.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  type Material,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Malla } from "./relieve";

const CAMPO_VISUAL = 35;
/** Dirección inicial de la cámara: de frente, un poco abajo y a la derecha, para leer el relieve. */
const DIRECCION_INICIAL = [0.32, -0.42, 1] as const;
/** La pieza se normaliza a esta medida: cambiar los mm no aleja ni acerca la vista. */
const TAMANO_ESCENA = 10;
const PASO_TECLADO = Math.PI / 12;

/** Luz cálida de una bombilla detrás de la litofanía. */
const LUZ_TRASERA = new Color("#fff1d6");
const SOMBRA_TRASERA = 0.08;

export class Escena {
  private readonly renderer: WebGLRenderer;
  private readonly escena = new Scene();
  private readonly camara = new PerspectiveCamera(CAMPO_VISUAL, 1, 0.1, 200);
  private readonly controles: OrbitControls;
  private readonly pieza = new Group();
  private readonly luces = new Group();
  private superficie: Mesh<BufferGeometry, Material> | null = null;
  private cuerpo: Mesh<BufferGeometry, Material> | null = null;
  private pendiente = 0;

  /** Lanza un error si el navegador no tiene WebGL: quien la crea decide qué mostrar. */
  constructor(lienzo: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({
      canvas: lienzo,
      antialias: true,
      alpha: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const cielo = new HemisphereLight("#ffffff", "#8a7560", 1.1);
    // Luz rasante desde arriba a la izquierda: hace que el relieve proyecte sombra propia.
    const rasante = new DirectionalLight("#ffffff", 2.4);
    rasante.position.set(-1.2, 1, 0.9);
    this.luces.add(cielo, rasante);
    this.escena.add(this.luces, this.pieza);

    this.controles = new OrbitControls(this.camara, lienzo);
    this.controles.enablePan = false;
    this.controles.minDistance = TAMANO_ESCENA * 0.6;
    this.controles.maxDistance = TAMANO_ESCENA * 5;
    this.controles.addEventListener("change", this.pintar);
    this.encuadrar();
  }

  /** Reemplaza la pieza. Con `contraluz`, la superficie se ve como una litofanía encendida. */
  mostrar(malla: Malla, color: string, contraluz: boolean): void {
    this.quitarPieza();
    const tono = new Color(color);

    const superficie = new BufferGeometry();
    superficie.setAttribute("position", new BufferAttribute(malla.superficie.posiciones, 3));
    superficie.setIndex(new BufferAttribute(malla.superficie.indices, 1));
    superficie.computeVertexNormals();
    const cuerpo = new BufferGeometry();
    cuerpo.setAttribute("position", new BufferAttribute(malla.cuerpo.posiciones, 3));
    cuerpo.computeVertexNormals();

    if (contraluz) {
      superficie.setAttribute("color", new BufferAttribute(coloresContraluz(malla.superficie.elevacion, tono), 3));
      this.superficie = new Mesh(superficie, new MeshBasicMaterial({ vertexColors: true }));
      this.cuerpo = new Mesh(
        cuerpo,
        new MeshBasicMaterial({
          color: tono.clone().multiplyScalar(SOMBRA_TRASERA),
        }),
      );
    } else {
      const material = new MeshStandardMaterial({
        color: tono,
        roughness: 0.6,
        metalness: 0,
      });
      this.superficie = new Mesh(superficie, material);
      this.cuerpo = new Mesh(cuerpo, material);
    }
    this.luces.visible = !contraluz;

    // Centrada en el grosor y normalizada: la vista no salta al cambiar las medidas.
    this.pieza.scale.setScalar(TAMANO_ESCENA / Math.max(malla.anchoMm, malla.altoMm));
    this.superficie.position.z = this.cuerpo.position.z = -malla.grosorMm / 2;
    this.pieza.add(this.superficie, this.cuerpo);
    this.pintar();
  }

  /** Vuelve a la vista de frente. */
  encuadrar(): void {
    const distancia = (TAMANO_ESCENA / 2 / Math.tan(((CAMPO_VISUAL / 2) * Math.PI) / 180)) * 1.35;
    const [x, y, z] = DIRECCION_INICIAL;
    const largo = Math.hypot(x, y, z);
    this.camara.position.set((x / largo) * distancia, (y / largo) * distancia, (z / largo) * distancia);
    this.pieza.rotation.set(0, 0, 0);
    this.controles.target.set(0, 0, 0);
    this.controles.update();
    this.pintar();
  }

  /** Flechas del teclado: giran la pieza sobre sí misma. Devuelve si usó la tecla. */
  girarConTecla(tecla: string): boolean {
    const giros: Record<string, [number, number]> = {
      ArrowLeft: [0, -PASO_TECLADO],
      ArrowRight: [0, PASO_TECLADO],
      ArrowUp: [-PASO_TECLADO, 0],
      ArrowDown: [PASO_TECLADO, 0],
    };
    const giro = giros[tecla];
    if (!giro) return false;
    this.pieza.rotation.x += giro[0];
    this.pieza.rotation.y += giro[1];
    this.pintar();
    return true;
  }

  ajustarTamano(ancho: number, alto: number): void {
    if (ancho === 0 || alto === 0) return;
    this.renderer.setSize(ancho, alto, false);
    this.camara.aspect = ancho / alto;
    this.camara.updateProjectionMatrix();
    this.pintar();
  }

  destruir(): void {
    cancelAnimationFrame(this.pendiente);
    this.controles.removeEventListener("change", this.pintar);
    this.controles.dispose();
    this.quitarPieza();
    this.renderer.dispose();
  }

  /** Agrupa los cambios de un mismo cuadro en una sola pintada. */
  private readonly pintar = () => {
    cancelAnimationFrame(this.pendiente);
    this.pendiente = requestAnimationFrame(() => this.renderer.render(this.escena, this.camara));
  };

  private quitarPieza(): void {
    const materiales = new Set<Material>();
    for (const malla of [this.superficie, this.cuerpo]) {
      if (!malla) continue;
      this.pieza.remove(malla);
      malla.geometry.dispose();
      materiales.add(malla.material);
    }
    materiales.forEach((m) => m.dispose());
    this.superficie = this.cuerpo = null;
  }
}

/**
 * A contraluz, la luz que atraviesa cada punto decae con el grosor (ley de Beer-Lambert):
 * lo delgado brilla y lo grueso queda en sombra. El filamento tiñe la luz con su color.
 */
function coloresContraluz(elevacion: Float32Array, tono: Color): Float32Array {
  const luz = LUZ_TRASERA.clone().multiply(tono);
  const colores = new Float32Array(elevacion.length * 3);
  const atenuacion = 3.2;
  const minimo = Math.exp(-atenuacion);
  for (let i = 0; i < elevacion.length; i++) {
    const paso = (Math.exp(-atenuacion * elevacion[i]!) - minimo) / (1 - minimo);
    const brillo = SOMBRA_TRASERA + (1 - SOMBRA_TRASERA) * paso;
    colores[i * 3] = luz.r * brillo;
    colores[i * 3 + 1] = luz.g * brillo;
    colores[i * 3 + 2] = luz.b * brillo;
  }
  return colores;
}
