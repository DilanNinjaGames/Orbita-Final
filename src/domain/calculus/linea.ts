/**
 * INTEGRAL DE LÍNEA del costo de combustible.
 *
 * El combustible para recorrer la curva C (la ruta dibujada) es:
 *
 *   Combustible = ∫_C ( k + c·‖∇f(x, y)‖ ) ds
 *
 * donde ds es el elemento de longitud de arco. Interpretación: una base
 * k por metro recorrido más un sobre-costo c proporcional a lo
 * empinado del campo (‖∇f‖), es decir, maniobrar contra pendientes
 * fuertes (cerca de agujeros negros) cuesta más.
 *
 * MÉTODOS NUMÉRICOS (integración a mano, sin librerías):
 *   - REGLA DEL TRAPECIO (sobre la longitud de arco s):
 *       ∫ g ds ≈ Σ_i (g_i + g_{i+1})/2 · (s_{i+1} − s_i)
 *   - REGLA DE SIMPSON 1/3 (sobre s, requiere n par de subintervalos):
 *       ∫ g ds ≈ (Δs/3) [g_0 + 4g_1 + 2g_2 + ... + 4g_{n−1} + g_n]
 *     Simpson interpola con parábolas y su error es O(Δs⁴).
 *
 * Parametrización: la polilínea del mouse se RE-MUESTREA uniformemente
 * por longitud de arco para que los nodos estén a distancia constante,
 * requisito de Simpson.
 *
 * Temario: integrales de línea de campos escalares.
 */
import { gradiente } from './derivadas.js';
import type { CampoEscalar, Curva2D, OpcionesLinea, Punto } from './tipos.js';

/**
 * Parametriza una polilínea (puntos crudos del mouse) como curva r(t)
 * con n+1 nodos equiespaciados por LONGITUD DE ARCO.
 */
export function parametrizarRuta(puntosCrudos: Punto[], n: number): Curva2D {
  if (puntosCrudos.length < 2 || n < 1) {
    const p = puntosCrudos[0] ?? { x: 0, y: 0 };
    return { puntos: [p, p], longitudesAcum: [0, 0], longitud: 0 };
  }
  // 1. Longitud de arco acumulada de la polilínea original.
  const sCrudo: number[] = [0];
  for (let i = 1; i < puntosCrudos.length; i++) {
    const d = Math.hypot(
      puntosCrudos[i].x - puntosCrudos[i - 1].x,
      puntosCrudos[i].y - puntosCrudos[i - 1].y,
    );
    sCrudo.push(sCrudo[i - 1] + d);
  }
  const L = sCrudo[sCrudo.length - 1];

  // 2. Re-muestreo: caminar la polilínea con paso constante L/n.
  const puntos: Punto[] = [];
  const longitudesAcum: number[] = [];
  let segmento = 1; // segmento actual de la polilínea original
  for (let i = 0; i <= n; i++) {
    const objetivo = (L * i) / n;
    while (segmento < puntosCrudos.length - 1 && sCrudo[segmento] < objetivo) segmento++;
    const s0 = sCrudo[segmento - 1];
    const s1 = sCrudo[segmento];
    const t = s1 > s0 ? (objetivo - s0) / (s1 - s0) : 0; // interpolación lineal
    const A = puntosCrudos[segmento - 1];
    const B = puntosCrudos[segmento];
    puntos.push({ x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t });
    longitudesAcum.push(objetivo);
  }
  return { puntos, longitudesAcum, longitud: L };
}

/**
 * Integrandos g_i = k + c·‖∇f(r(t_i))‖ evaluados en cada nodo.
 */
function integrandos(campo: CampoEscalar, ruta: Curva2D, k: number, c: number, h: number): number[] {
  return ruta.puntos.map((p) => k + c * gradiente(campo, p.x, p.y, h).magnitud);
}

/**
 * Integral de línea ∫_C (k + c·‖∇f‖) ds por la REGLA DEL TRAPECIO
 * sobre la longitud de arco (los nodos son equiespaciados).
 */
export function integralLineaTrapecio(
  campo: CampoEscalar,
  ruta: Curva2D,
  opts: Omit<OpcionesLinea, 'metodo'>,
): number {
  const g = integrandos(campo, ruta, opts.k, opts.c, opts.h);
  const n = ruta.puntos.length - 1;
  const ds = ruta.longitud / n;
  let suma = 0;
  for (let i = 0; i < n; i++) {
    suma += ((g[i] + g[i + 1]) / 2) * ds;
  }
  return suma;
}

/**
 * Integral de línea por la REGLA DE SIMPSON 1/3 sobre la longitud de
 * arco. Requiere un número PAR de subintervalos; si n es impar se
 * completa el último tramo con un trapecio (documentado).
 */
export function integralLineaSimpson(
  campo: CampoEscalar,
  ruta: Curva2D,
  opts: Omit<OpcionesLinea, 'metodo'>,
): number {
  const g = integrandos(campo, ruta, opts.k, opts.c, opts.h);
  let n = ruta.puntos.length - 1;
  if (n === 0) return 0;
  let restarTrapecio = false;
  if (n % 2 === 1) {
    // último subintervalo por trapecio
    restarTrapecio = true;
    n -= 1;
  }
  const ds = ruta.longitud / (ruta.puntos.length - 1); // paso uniforme real
  let suma = g[0] + g[n];
  for (let i = 1; i < n; i++) {
    suma += i % 2 === 1 ? 4 * g[i] : 2 * g[i];
  }
  let resultado = (ds / 3) * suma;
  if (restarTrapecio) {
    const iFinal = ruta.puntos.length - 2;
    resultado += ((g[iFinal] + g[iFinal + 1]) / 2) * ds;
  }
  return resultado;
}

/**
 * Calcula la integral con ambos métodos (para comparar en el HUD
 * del modo explicación).
 */
export function integralLineaAmbos(
  campo: CampoEscalar,
  ruta: Curva2D,
  opts: Omit<OpcionesLinea, 'metodo'>,
): { trapecio: number; simpson: number } {
  return {
    trapecio: integralLineaTrapecio(campo, ruta, opts),
    simpson: integralLineaSimpson(campo, ruta, opts),
  };
}
