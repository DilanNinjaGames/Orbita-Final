/**
 * Gestión de la ruta dibujada por el jugador.
 *
 * Flujo:
 *   1. El mouse deja una polilínea (puntos crudos).
 *   2. `costoPrevisto` calcula la integral de línea
 *      ∫_C (k + c·‖∇f‖) ds sobre la polilínea (vista previa del HUD),
 *      con trapecio Y Simpson para comparar.
 *   3. `iniciarRuta` parametriza la polilínea (nodos equiespaciados).
 *   4. `avanzarRuta` mueve la nave un paso y descuenta el combustible
 *      proporcional a la porción de arco recorrida, con el mismo
 *      integrando (k + c·‖∇f‖): el gasto real converge a la integral
 *      de línea estimada.
 */
import { gradiente } from '../domain/calculus/derivadas.js';
import { integralLineaAmbos, parametrizarRuta } from '../domain/calculus/linea.js';
import type { CampoEscalar, Curva2D, Punto } from '../domain/calculus/tipos.js';
import type { RutaActiva, EstadoNave } from './estado.js';

/** Costo base por píxel de ruta (k) y peso del gradiente (c). */
export const K_RUTA = 0.02;
export const C_RUTA = 6;

/** Velocidad de seguimiento de la ruta (px/s). */
export const VEL_RUTA = 190;

/** Número de nodos de la parametrización (par, para Simpson). */
const NODOS = 240;

/**
 * Costo previsto de una polilínea con trapecio y Simpson (HUD).
 * Devuelve null si la polilínea es trivial.
 */
export function costoPrevisto(
  campo: CampoEscalar,
  puntosCrudos: Punto[],
): { trapecio: number; simpson: number } | null {
  if (puntosCrudos.length < 2) return null;
  const ruta: Curva2D = parametrizarRuta(puntosCrudos, NODOS);
  return integralLineaAmbos(campo, ruta, { k: K_RUTA, c: C_RUTA, h: 1 });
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
 * Avanza la nave un paso siguiendo la ruta activa. Devuelve la nave
 * nueva, la ruta restante (null al terminar) y el combustible gastado
 * en el paso: gasto = (k + c·‖∇f(pos)‖)·longitudRecorrida, el mismo
 * integrando de la integral de línea, evaluado en vivo.
 */
export function avanzarRuta(
  campo: CampoEscalar,
  ruta: RutaActiva,
  nave: EstadoNave,
  dt: number,
): { nave: EstadoNave; ruta: RutaActiva | null; combustibleGastado: number } {
  const objetivo = ruta.puntos[ruta.objetivo];
  if (!objetivo) return { nave, ruta: null, combustibleGastado: 0 };

  const dx = objetivo.x - nave.pos.x;
  const dy = objetivo.y - nave.pos.y;
  const dist = Math.hypot(dx, dy);
  const avance = Math.min(ruta.velocidad * dt, dist || ruta.velocidad * dt);

  const m = gradiente(campo, nave.pos.x, nave.pos.y, 1).magnitud;
  const gasto = (K_RUTA + C_RUTA * m) * avance;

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
