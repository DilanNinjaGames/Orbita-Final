/**
 * Reglas de victoria y derrota (funciones puras sobre el estado).
 *
 * Victoria: la nave entra en el círculo de salida (B · PORTAL).
 * Derrota (en orden de prioridad):
 *   1. Choca con el horizonte de un agujero negro.
 *   2. Choca con una roca (radioColision).
 *   3. Se queda sin combustible.
 *   4. El escudo satura de radiación.
 */
import { calcularRango } from './rango.js';
import { posRoca } from './estado.js';
import type { EstadoJuego } from './estado.js';

export interface Veredicto {
  gano: boolean | null; // null: la partida sigue
  motivo: string;
}

/** Evalúa las condiciones sobre el estado. No muta nada. */
export function evaluarReglas(estado: EstadoJuego): Veredicto {
  const nivel = estado.nivel;
  const p = estado.nave.pos;

  // Victoria PRIMERO: si la nave llegó a B, gana aunque el combustible
  // sea 0 exactamente en ese último paso (la derrota por combustible no
  // debe cancelar una victoria simultánea).
  const s = nivel.salida;
  if (Math.hypot(p.x - s.x, p.y - s.y) < s.radio) {
    return { gano: true, motivo: '¡Llegaste al Portal!' };
  }

  // 1. Colisión con horizonte de agujero negro.
  for (const fuente of nivel.fuentes) {
    if (fuente.tipo !== 'agujero' || fuente.masa <= 0) continue;
    const d = Math.hypot(p.x - fuente.x, p.y - fuente.y);
    if (d < nivel.radioAgujero) {
      return { gano: false, motivo: 'Caíste en el horizonte de sucesos de un agujero negro' };
    }
  }

  // 2. Colisión con roca.
  for (const roca of nivel.rocas) {
    const pos = posRoca(roca, estado.tiempoVuelo);
    const d = Math.hypot(p.x - pos.x, p.y - pos.y);
    if (d < roca.radioColision) {
      return { gano: false, motivo: 'La sonda chocó con una roca' };
    }
  }

  // 3. Sin combustible.
  if (estado.combustible <= 0) {
    return { gano: false, motivo: 'Te quedaste sin combustible' };
  }

  // 4. Escudo saturado.
  if (estado.radiacionAcumulada > nivel.radiacionMaxima) {
    return { gano: false, motivo: 'El escudo saturó de radiación' };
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

/**
 * Verifica si una polilínea choca con alguna roca o agujero,
 * usando las posiciones de las rocas en el instante estimado
 * de paso (distancia_acumulada / VEL_RUTA).
 * Devuelve la primera advertencia encontrada, o null.
 */
export function advertenciaRuta(
  puntos: { x: number; y: number }[],
  nivel: EstadoJuego['nivel'],
  velRuta = 190,
): string | null {
  let distAcum = 0;
  for (let i = 0; i < puntos.length; i++) {
    if (i > 0) {
      distAcum += Math.hypot(
        puntos[i].x - puntos[i - 1].x,
        puntos[i].y - puntos[i - 1].y,
      );
    }
    const t = distAcum / velRuta; // tiempo estimado hasta este punto
    const p = puntos[i];

    // Roca en su posición estimada en t.
    for (const roca of nivel.rocas) {
      const pos = posRoca(roca, t);
      if (Math.hypot(p.x - pos.x, p.y - pos.y) < roca.radioColision) {
        return 'RUTA CHOCA CON UNA ROCA';
      }
    }

    // Horizonte de agujero negro (posición siempre fija).
    for (const fuente of nivel.fuentes) {
      if (fuente.tipo !== 'agujero' || fuente.masa <= 0) continue;
      if (Math.hypot(p.x - fuente.x, p.y - fuente.y) < nivel.radioAgujero) {
        return 'RUTA CRUZA UN HORIZONTE DE SUCESOS';
      }
    }
  }
  return null;
}
