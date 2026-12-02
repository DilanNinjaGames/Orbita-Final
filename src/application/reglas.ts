/**
 * Reglas de victoria y derrota (funciones puras sobre el estado).
 *
 * Victoria: la nave entra en el círculo de salida.
 * Derrota: combustible ≤ 0, radiación acumulada > máximo, o caída al
 * horizonte de un agujero negro (distancia al centro < radio).
 */
import type { EstadoJuego } from './estado.js';

export function evaluarReglas(estado: EstadoJuego): void {
  if (estado.fase !== 'jugando') return;
  const nivel = estado.nivel;
  const p = estado.nave.pos;

  // Derrota: caída en un agujero negro.
  for (const fuente of nivel.fuentes) {
    if (fuente.tipo !== 'agujero' || fuente.masa <= 0) continue;
    const d = Math.hypot(p.x - fuente.x, p.y - fuente.y);
    if (d < nivel.radioAgujero) {
      estado.fase = 'perdido';
      estado.motivo = 'Caíste en el horizonte de sucesos de un agujero negro';
      return;
    }
  }

  // Derrota: sin combustible.
  if (estado.combustible <= 0) {
    estado.fase = 'perdido';
    estado.motivo = 'Te quedaste sin combustible';
    estado.combustible = 0;
    return;
  }

  // Derrota: sobredosis de radiación (∭ρdV acumulada).
  if (estado.radiacionAcumulada > nivel.radiacionMaxima) {
    estado.fase = 'perdido';
    estado.motivo = 'El escudo saturó de radiación';
    return;
  }

  // Victoria: zona de salida.
  const s = nivel.salida;
  if (Math.hypot(p.x - s.x, p.y - s.y) < s.radio) {
    estado.fase = 'ganado';
    estado.motivo = '¡Escapaste del sector!';
  }
}
