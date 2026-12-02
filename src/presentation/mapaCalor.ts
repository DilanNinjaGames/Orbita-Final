/**
 * Mapa de calor del campo escalar f(x, y) (capa presentation).
 *
 * La malla se muestrea en BAJA resolución (paso 16 px de mundo) sobre
 * un canvas offscreen y se pinta con un colormap azul→amarillo→rojo
 * aplicado por CUANTILES (para que los 3 niveles se vean bien sin
 * calibrar por nivel). El offscreen se recalcula SOLO cuando cambian
 * las fuentes del nivel (caché por hash).
 */
import { construirCampo, muestrearMalla } from '../domain/calculus/campo.js';
import type { CampoEscalar, Fuente, Malla } from '../domain/calculus/tipos.js';
import type { Nivel } from '../application/estado.js';

const PASO = 16;

/** Hash simple de las fuentes: cambia ⇒ recalcula. */
function hashFuentes(fuentes: readonly Fuente[]): string {
  return fuentes.map((f) => `${f.x},${f.y},${f.masa},${f.tipo}`).join('|');
}

/** Colormap azul → cian → amarillo → rojo (t ∈ [0, 1]). */
function color(t: number): [number, number, number] {
  // 4 paradas interpoladas linealmente.
  const paradas: [number, [number, number, number]][] = [
    [0.0, [10, 12, 60]],
    [0.35, [20, 90, 160]],
    [0.65, [220, 180, 40]],
    [1.0, [220, 40, 20]],
  ];
  for (let i = 0; i < paradas.length - 1; i++) {
    const [t0, c0] = paradas[i];
    const [t1, c1] = paradas[i + 1];
    if (t >= t0 && t <= t1) {
      const u = (t - t0) / (t1 - t0);
      return [
        Math.round(c0[0] + u * (c1[0] - c0[0])),
        Math.round(c0[1] + u * (c1[1] - c0[1])),
        Math.round(c0[2] + u * (c1[2] - c0[2])),
      ];
    }
  }
  return paradas[paradas.length - 1][1];
}

/** Cuantiles: t normalizado por rango de percentiles 2–98. */
function normalizarPorCuantiles(malla: Malla): number[][] {
  const planos = malla.valores.flat();
  const ordenados = [...planos].sort((a, b) => a - b);
  const min = ordenados[Math.floor(0.02 * ordenados.length)];
  const max = ordenados[Math.floor(0.98 * ordenados.length)];
  const rango = max - min || 1;
  return malla.valores.map((fila) => fila.map((v) => (v - min) / rango));
}

export interface MapaCalor {
  canvas: HTMLCanvasElement;
  campo: CampoEscalar;
  actualizar(nivel: Nivel): void;
}

/**
 * Crea el mapa de calor offscreen del nivel. `actualizar` recalcula
 * la malla solo si las fuentes cambiaron respecto a la última vez.
 */
export function crearMapaCalor(nivel: Nivel): MapaCalor {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  canvas.width = nivel.ancho;
  canvas.height = nivel.alto;

  let hashActual = '';
  let campo = construirCampo(nivel.fuentes);

  const recalcular = (n: Nivel): void => {
    campo = construirCampo(n.fuentes);
    const malla = muestrearMalla(campo, 0, 0, n.ancho, n.alto, PASO);
    const t = normalizarPorCuantiles(malla);
    // Pintar por bloques de PASO×PASO.
    for (let fila = 0; fila < malla.filas; fila++) {
      for (let col = 0; col < malla.columnas; col++) {
        const [r, g, b] = color(t[fila][col]);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(col * PASO, fila * PASO, PASO, PASO);
      }
    }
  };

  const interfaz: MapaCalor = {
    canvas,
    get campo(): CampoEscalar {
      return campo;
    },
    actualizar(n: Nivel): void {
      const h = hashFuentes(n.fuentes);
      if (h !== hashActual) {
        hashActual = h;
        recalcular(n);
      }
    },
  };
  return interfaz;
}

/** Campo del nivel actual (para radar y costos). */
export function campoDeNivel(nivel: Nivel): CampoEscalar {
  return construirCampo(nivel.fuentes);
}
