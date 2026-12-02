/**
 * Radar: en la posición de la nave se dibujan TRES flechas:
 *   - ∂f/∂x (rojo), ∂f/∂y (azul): las derivadas parciales.
 *   - −∇f (blanco): la fuerza gravitacional resultante.
 * La longitud se escala logarítmicamente (clamp) porque ‖∇f‖ crece
 * mucho cerca de las masas.
 */
import { gradiente } from '../domain/calculus/derivadas.js';
import type { CampoEscalar, Punto } from '../domain/calculus/tipos.js';

const ESCALA_BASE = 400;
const LONGITUD_MAX = 90;

function flecha(
  ctx: CanvasRenderingContext2D,
  desde: Punto,
  vx: number,
  vy: number,
  trazo: string,
): void {
  const len = Math.hypot(vx, vy);
  if (len < 1) return;
  // Escala logarítmica: crece rápido al inicio y se satura.
  const t = Math.log10(1 + len * ESCALA_BASE) / Math.log10(1 + 1e5);
  const L = Math.min(LONGITUD_MAX, t * LONGITUD_MAX);
  const ux = vx / len;
  const uy = vy / len;
  const x2 = desde.x + ux * L;
  const y2 = desde.y + uy * L;
  ctx.strokeStyle = trazo;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(desde.x, desde.y);
  ctx.lineTo(x2, y2);
  // Punta de flecha.
  const ang = Math.atan2(uy, ux);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 8 * Math.cos(ang - 0.4), y2 - 8 * Math.sin(ang - 0.4));
  ctx.lineTo(x2 - 8 * Math.cos(ang + 0.4), y2 - 8 * Math.sin(ang + 0.4));
  ctx.closePath();
  ctx.fillStyle = trazo;
  ctx.fill();
  ctx.stroke();
}

/** Dibuja el radar de la nave sobre el ctx del juego. */
export function dibujarRadar(ctx: CanvasRenderingContext2D, campo: CampoEscalar, pos: Punto, h = 1): void {
  const g = gradiente(campo, pos.x, pos.y, h);
  flecha(ctx, pos, g.gx, 0, 'rgba(255,80,80,0.95)'); // ∂f/∂x
  flecha(ctx, pos, 0, g.gy, 'rgba(80,140,255,0.95)'); // ∂f/∂y
  flecha(ctx, pos, -g.gx, -g.gy, 'rgba(255,255,255,0.95)'); // −∇f
}
