/**
 * Física del juego: la nave se mueve bajo la fuerza −∇f.
 *
 * f es el potencial gravitacional (campo.ts). La aceleración
 * gravitacional es proporcional a −∇f: apunta hacia donde el
 * potencial DECRECE más rápido, es decir, hacia las masas.
 *
 *   a = EMPUJE·empujeJugador + G_ESCALA·(−∇f(pos))
 *
 * Integración SEMI-IMPLÍCITA de Euler (símplectica de primer orden):
 *   v(t+dt) = v(t) + a·dt
 *   x(t+dt) = x(t) + v(t+dt)·dt
 * A diferencia de Euler explícito, no inyecta energía en órbitas,
 * lo que evita que la nave "explote" cerca de un agujero negro.
 */
import { gradiente } from '../domain/calculus/derivadas.js';
import type { CampoEscalar, Punto } from '../domain/calculus/tipos.js';
import type { EstadoNave } from './estado.js';

/** Aceleración de empuje del teclado (px/s²). */
export const ACELERACION_EMPUJE = 260;

/** Escala entre el gradiente del potencial y la aceleración real. */
export const G_ESCALA = 9000;

/** Rozamiento leve: hace la nave controlable. */
export const FRICCION = 0.25; // por segundo

/** Velocidad máxima (px/s) para estabilidad. */
export const VEL_MAX = 420;

/** Aceleración total de la nave en su posición actual. */
export function aceleracion(campo: CampoEscalar, pos: Punto, empuje: Punto): Punto {
  const g = gradiente(campo, pos.x, pos.y, 1); // h=1 px: escala del mundo
  // Fuerza gravitacional = −∇f, escalada. gradiente() devuelve la
  // dirección de MÁXIMO AUMENTO de f; la fuerza va en sentido contrario.
  return {
    x: empuje.x * ACELERACION_EMPUJE - G_ESCALA * g.gx,
    y: empuje.y * ACELERACION_EMPUJE - G_ESCALA * g.gy,
  };
}

/**
 * Un paso de integración (llamado por el bucle con dt fijo).
 * Actualiza velocidad y posición de la nave. Devuelve la nueva nave
 * (función pura: no muta el estado que recibe).
 */
export function pasoNave(campo: CampoEscalar, nave: EstadoNave, empuje: Punto, dt: number): EstadoNave {
  const a = aceleracion(campo, nave.pos, empuje);
  let vel = { x: nave.vel.x + a.x * dt, y: nave.vel.y + a.y * dt };
  // Fricción exponencial: v *= (1 − fricción·dt)
  const factor = Math.max(0, 1 - FRICCION * dt);
  vel = { x: vel.x * factor, y: vel.y * factor };
  // Límite de velocidad.
  const v = Math.hypot(vel.x, vel.y);
  if (v > VEL_MAX) vel = { x: (vel.x / v) * VEL_MAX, y: (vel.y / v) * VEL_MAX };
  return { pos: { x: nave.pos.x + vel.x * dt, y: nave.pos.y + vel.y * dt }, vel };
}
