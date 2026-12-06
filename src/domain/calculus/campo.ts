/**
 * Campos escalares f(x, y).
 *
 * FORMULA (potencial gravitacional como suma de fuentes):
 *   f(x, y) = Σ_i  −M_i / sqrt((x−x_i)² + (y−y_i)² + ε²)
 *   + B · sin(α·x) · cos(β·y)   [solo fuentes de tipo 'magnetico']
 *
 * El término ε² (regularización) evita la singularidad en el centro
 * de cada fuente: sin él, f → −∞ en (x_i, y_i). Con ε > 0 el campo
 * es suave pero muy pronunciado cerca de la masa, lo que permite
 * calcular derivadas por diferencias finitas sin dividir por cero.
 *
 * Temario: campos escalares de varias variables, nivel de superficies
 * (el mapa de calor es una visualización de los niveles de f).
 */
import type { CampoEscalar, Fuente, Malla, Punto } from './tipos.js';

/** Regularización ε: radio suave de cada fuente. */
export const EPSILON = 50;

/**
 * Amplitud de la componente magnética suave por unidad de masa
 * de las fuentes de tipo 'magnetico'.
 */
const AMPLITUD_MAGNETICA = 1;

/** Frecuencias de la componente suave (senos y cosenos). */
const ALPHA = 0.008;
const BETA = 0.006;

/**
 * Construye el campo escalar a partir de la lista de fuentes.
 * Devuelve una función pura f(x, y).
 *
 * Para cada agujero negro de masa M_i en (x_i, y_i):
 *   contribución = −M_i / sqrt((x−x_i)² + (y−y_i)² + ε²)
 * Para cada fuente magnética:
 *   contribución = M_i · sin(αx) · cos(βy)   (campo suave)
 * Para cada roca de altura h y dispersión σ:
 *   contribución = h · exp( −((x−xr)²+(y−yr)²) / (2σ²) )
 *   (colina gaussiana positiva: eleva f cerca de la roca y se ve
 *    como zona cálida en el mapa de calor).
 *
 * Temario: campos escalares, suma de funciones escalares,
 * gaussiana bidimensional como nivel de superficie.
 */
export function construirCampo(fuentes: readonly Fuente[]): CampoEscalar {
  return (x: number, y: number): number => {
    let total = 0;
    for (const fuente of fuentes) {
      if (fuente.masa === 0) continue;
      if (fuente.tipo === 'agujero') {
        const dx = x - fuente.x;
        const dy = y - fuente.y;
        total -= fuente.masa / Math.sqrt(dx * dx + dy * dy + EPSILON * EPSILON);
      } else if (fuente.tipo === 'magnetico') {
        // componente magnética suave: senos y cosenos
        total += fuente.masa * AMPLITUD_MAGNETICA * Math.sin(ALPHA * x) * Math.cos(BETA * y);
      } else {
        // tipo 'roca': colina gaussiana positiva
        // f_roca = h · exp( −d² / (2σ²) )
        const sigma = fuente.sigma ?? EPSILON;
        const dx = x - fuente.x;
        const dy = y - fuente.y;
        const d2 = dx * dx + dy * dy;
        total += fuente.masa * Math.exp(-d2 / (2 * sigma * sigma));
      }
    }
    return total;
  };
}

/**
 * Evalúa f en un punto (envoltorio explícito, útil para tipar el radar).
 */
export function evaluarCampo(f: CampoEscalar, p: Punto): number {
  return f(p.x, p.y);
}

/**
 * Muestrea f en una malla regular de baja resolución (para el mapa de calor).
 * La malla cubre [x0, x0+ancho] × [y0, y0+alto] con el paso dado.
 * valores[fila][columna] = f(x0 + columna·paso, y0 + fila·paso).
 */
export function muestrearMalla(
  f: CampoEscalar,
  x0: number,
  y0: number,
  ancho: number,
  alto: number,
  paso: number,
): Malla {
  const columnas = Math.floor(ancho / paso) + 1;
  const filas = Math.floor(alto / paso) + 1;
  const valores: number[][] = [];
  for (let fila = 0; fila < filas; fila++) {
    const y = y0 + fila * paso;
    const filaValores: number[] = new Array(columnas);
    for (let col = 0; col < columnas; col++) {
      filaValores[col] = f(x0 + col * paso, y);
    }
    valores.push(filaValores);
  }
  return { valores, x0, y0, paso, columnas, filas };
}
