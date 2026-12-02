/**
 * Derivadas parciales y gradiente por DIFERENCIAS FINITAS CENTRALES.
 *
 * FORMULA (diferencia central de primer orden, error O(h²)):
 *   ∂f/∂x ≈ ( f(x+h, y) − f(x−h, y) ) / (2h)
 *   ∂f/∂y ≈ ( f(x, y+h) − f(x, y−h) ) / (2h)
 *
 * La central es más precisa que la adelantada (x+h)/h porque el error
 * de truncamiento es O(h²) en vez de O(h): el término cuadrático de
 * Taylor se cancela por simetría.
 *
 * Gradiente:
 *   ∇f = (∂f/∂x, ∂f/∂y),  ‖∇f‖ = sqrt(gx² + gy²),
 *   dirección = atan2(gy, gx)
 *
 * La fuerza gravitacional del juego es −∇f (f es un potencial).
 *
 * Temario: derivadas parciales, gradiente, dirección de máximo crecimiento.
 */
import type { CampoEscalar, Gradiente } from './tipos.js';

/** Paso por defecto para las diferencias finitas. */
export const H_POR_DEFECTO = 1e-4;

/**
 * ∂f/∂x en (x, y) por diferencia central con paso h.
 */
export function parcialX(f: CampoEscalar, x: number, y: number, h = H_POR_DEFECTO): number {
  return (f(x + h, y) - f(x - h, y)) / (2 * h);
}

/**
 * ∂f/∂y en (x, y) por diferencia central con paso h.
 */
export function parcialY(f: CampoEscalar, x: number, y: number, h = H_POR_DEFECTO): number {
  return (f(x, y + h) - f(x, y - h)) / (2 * h);
}

/**
 * Gradiente completo de f en (x, y): componentes, magnitud y dirección.
 */
export function gradiente(f: CampoEscalar, x: number, y: number, h = H_POR_DEFECTO): Gradiente {
  const gx = parcialX(f, x, y, h);
  const gy = parcialY(f, x, y, h);
  return {
    gx,
    gy,
    magnitud: Math.hypot(gx, gy),
    direccion: Math.atan2(gy, gx),
  };
}
