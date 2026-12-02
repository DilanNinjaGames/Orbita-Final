/**
 * Reglas de victoria y derrota (funciones puras sobre el estado).
 *
 * Victoria: la nave entra en el círculo de salida (B · PORTAL).
 * Derrota: combustible ≤ 0, radiación acumulada > máximo, o caída al
 * horizonte de un agujero negro.
 *
 * v2: en vez de mutar la fase directamente, devuelven un resultado
 * que el bucle aplica con la acción TERMINAR de la máquina de estados.
 */
import { calcularRango } from './rango.js';
import type { EstadoJuego } from './estado.js';

export interface Veredicto {
  gano: boolean | null; // null: la partida sigue
  motivo: string;
}

/** Evalúa las condiciones sobre el estado. No muta nada. */
export function evaluarReglas(estado: EstadoJuego): Veredicto {
  const nivel = estado.nivel;
  const p = estado.nave.pos;

  for (const fuente of nivel.fuentes) {
    if (fuente.tipo !== 'agujero' || fuente.masa <= 0) continue;
    const d = Math.hypot(p.x - fuente.x, p.y - fuente.y);
    if (d < nivel.radioAgujero) {
      return { gano: false, motivo: 'Caíste en el horizonte de sucesos de un agujero negro' };
    }
  }

  if (estado.combustible <= 0) {
    return { gano: false, motivo: 'Te quedaste sin combustible' };
  }

  if (estado.radiacionAcumulada > nivel.radiacionMaxima) {
    return { gano: false, motivo: 'El escudo saturó de radiación' };
  }

  const s = nivel.salida;
  if (Math.hypot(p.x - s.x, p.y - s.y) < s.radio) {
    return { gano: true, motivo: '¡Llegaste al Portal!' };
  }

  return { gano: null, motivo: '' };
}

/** Construye el resultado final (rango incluido) al terminar. */
export function construirResultado(estado: EstadoJuego, gano: boolean, motivo: string) {
  const nivel = estado.nivel;
  return {
    gano,
    motivo,
    ...calcularRango(
      Math.max(0, estado.combustible),
      nivel.combustibleInicial,
      estado.radiacionAcumulada,
      nivel.radiacionMaxima,
      nivel.pesosRango,
      nivel.umbralesRango,
    ),
  };
}
