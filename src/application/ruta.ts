/**
 * Gestión de la ruta dibujada por el jugador.
 *
 * Combustible de una ruta C:
 *
 *   Combustible = ∫_C ( k + c·‖∇f(x, y)‖_acotado ) ds
 *
 * CLAMP DEL GRADIENTE (fix Bug 1): el ‖∇f‖ que entra al COSTO se
 * acota a maxGradiente (configurable por nivel). Motivo: cerca de una
 * singularidad ‖∇f‖ crece sin cota y hace explotar la integral
 * (medido: 41 unidades/px ⇒ costo 28 567 vs tanque 90). El cálculo
 * puro del gradiente en domain/calculus NO se modifica: el límite
 * vive solo en este modelo de costo.
 *
 * El consumo real por longitud de arco usa EL MISMO integrando
 * acotado que la vista previa (trapecio/Simpson), así preview y
 * gasto real coinciden en unidades y magnitud.
 */
import { gradiente } from '../domain/calculus/derivadas.js';
import { parametrizarRuta } from '../domain/calculus/linea.js';
import type { CampoEscalar, Curva2D, Punto } from '../domain/calculus/tipos.js';
import type { Nivel, RutaActiva, EstadoNave } from './estado.js';

/** Modelo de costo por nivel (k base, c peso, tope del gradiente). */
export type ModeloCosto = { k: number; c: number; maxGradiente: number };

/** Velocidad de seguimiento de la ruta (px/s), constante por arco. */
export const VEL_RUTA = 190;

/** Número de nodos de la parametrización (par, para Simpson). */
const NODOS = 240;

/** Gradiente acotado que entra al modelo de costo. */
export function gradienteCosto(campo: CampoEscalar, x: number, y: number, modelo: ModeloCosto): number {
  return Math.min(gradiente(campo, x, y, 1).magnitud, modelo.maxGradiente);
}

/** Integrando k + c·‖∇f‖_acotado en un punto. */
export function integrando(campo: CampoEscalar, x: number, y: number, modelo: ModeloCosto): number {
  return modelo.k + modelo.c * gradienteCosto(campo, x, y, modelo);
}

/**
 * Costo previsto de una polilínea con trapecio y Simpson (HUD/preview).
 */
export function costoPrevisto(
  campo: CampoEscalar,
  puntosCrudos: Punto[],
  modelo: ModeloCosto,
): { trapecio: number; simpson: number } | null {
  if (puntosCrudos.length < 2) return null;
  const ruta: Curva2D = parametrizarRuta(puntosCrudos, NODOS);
  // El "campo" que integra la regla numérica es el PROPIO integrando
  // acotado: así la vista previa usa exactamente el mismo modelo de
  // costo que el consumo real de avanzarRuta.
  return integralDirecta((x, y) => integrando(campo, x, y, modelo), ruta);
}

/** Integral del integrando-constante-por-punto sobre la ruta (trapecio + Simpson). */
function integralDirecta(f: CampoEscalar, ruta: Curva2D): { trapecio: number; simpson: number } {
  const g = ruta.puntos.map((p) => f(p.x, p.y));
  const n = ruta.puntos.length - 1;
  if (n === 0) return { trapecio: 0, simpson: 0 };
  const ds = ruta.longitud / n;
  // Trapecio.
  let trapecio = 0;
  for (let i = 0; i < n; i++) trapecio += ((g[i] + g[i + 1]) / 2) * ds;
  // Simpson 1/3 (n par; último tramo por trapecio si es impar).
  let m = n % 2 === 0 ? n : n - 1;
  let simpson = 0;
  if (m > 0) {
    let suma = g[0] + g[m];
    for (let i = 1; i < m; i++) suma += i % 2 === 1 ? 4 * g[i] : 2 * g[i];
    simpson = (ds / 3) * suma;
  }
  if (m < n) simpson += ((g[n - 1] + g[n]) / 2) * ds;
  return { trapecio, simpson };
}

/**
 * Inicia la ejecución de una ruta a partir de la polilínea del mouse.
 * Empieza en el nodo más cercano a la nave.
 */
export function iniciarRuta(puntosCrudos: Punto[], desde: Punto): RutaActiva | null {
  if (puntosCrudos.length < 2) return null;
  const { puntos } = parametrizarRuta(puntosCrudos, NODOS);
  if (puntos.length < 2) return null;
  let mejorIndice = 0;
  let mejorDist = Infinity;
  for (let i = 0; i < puntos.length; i++) {
    const d = Math.hypot(puntos[i].x - desde.x, puntos[i].y - desde.y);
    if (d < mejorDist) {
      mejorDist = d;
      mejorIndice = i;
    }
  }
  return { puntos, objetivo: Math.min(mejorIndice + 1, puntos.length - 1), velocidad: VEL_RUTA };
}

/**
 * Avanza la nave un paso siguiendo la ruta a VELOCIDAD CONSTANTE por
 * longitud de arco (el campo gravitacional NO afecta el movimiento
 * durante la ruta: solo el costo). Gasto del paso = integrando
 * acotado · longitud recorrida: el mismo de la vista previa.
 */
export function avanzarRuta(
  campo: CampoEscalar,
  ruta: RutaActiva,
  nave: EstadoNave,
  dt: number,
  modelo: ModeloCosto,
): { nave: EstadoNave; ruta: RutaActiva | null; combustibleGastado: number } {
  const objetivo = ruta.puntos[ruta.objetivo];
  if (!objetivo) return { nave, ruta: null, combustibleGastado: 0 };

  const dx = objetivo.x - nave.pos.x;
  const dy = objetivo.y - nave.pos.y;
  const dist = Math.hypot(dx, dy);
  const avance = Math.min(ruta.velocidad * dt, dist || ruta.velocidad * dt);

  const gasto = integrando(campo, nave.pos.x, nave.pos.y, modelo) * avance;

  const nuevaNave: EstadoNave = { pos: { ...nave.pos }, vel: { ...nave.vel } };

  if (dist <= avance || dist === 0) {
    nuevaNave.pos = { x: objetivo.x, y: objetivo.y };
    nuevaNave.vel = { x: 0, y: 0 };
    const siguiente = ruta.objetivo + 1;
    const terminada = siguiente >= ruta.puntos.length;
    return {
      nave: nuevaNave,
      ruta: terminada ? null : { ...ruta, objetivo: siguiente },
      combustibleGastado: gasto,
    };
  }

  const ux = dx / dist;
  const uy = dy / dist;
  nuevaNave.pos = { x: nave.pos.x + ux * avance, y: nave.pos.y + uy * avance };
  nuevaNave.vel = { x: ux * ruta.velocidad, y: uy * ruta.velocidad };
  return { nave: nuevaNave, ruta, combustibleGastado: gasto };
}

/** Modelo de costo del nivel (helper). */
export function modeloDeNivel(nivel: Nivel): ModeloCosto {
  return nivel.costo;
}
