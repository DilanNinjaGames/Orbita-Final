/**
 * Cámara con SACUDIDA cerca de singularidades.
 *
 * intensidad ∝ cercanía a la zona inestable, decae exponencialmente
 * al salir. Se aplica como translate del mundo antes de dibujar. La
 * opción "reducir efectos" la desactiva.
 */
import type { EstadoJuego } from '../application/estado.js';
import { RADIO_ZONA_INESTABLE } from '../application/bucle.js';

export interface Camara {
  /** Actualiza la intensidad según el estado (una vez por frame). */
  actualizar(estado: EstadoJuego, dt: number): void;
  /** Offset de sacudida actual (px). */
  offset(): { x: number; y: number };
}

export function crearCamara(reducirEfectos: () => boolean): Camara {
  let intensidad = 0;

  return {
    actualizar(estado, dt): void {
      if (reducirEfectos()) {
        intensidad = 0;
        return;
      }
      const nivel = estado.nivel;
      const p = estado.nave.pos;
      const radio = RADIO_ZONA_INESTABLE(nivel.radioAgujero);
      let objetivo = 0;
      for (const f of nivel.fuentes) {
        if (f.tipo !== 'agujero') continue;
        const d = Math.hypot(p.x - f.x, p.y - f.y);
        if (d < radio) {
          // 0 en el borde, 1 en el horizonte.
          objetivo = Math.max(objetivo, 1 - (d - nivel.radioAgujero) / (radio - nivel.radioAgujero));
        }
      }
      // Persecución suave: sube rápido, baja con decay.
      intensidad += (objetivo - intensidad) * Math.min(1, dt * (objetivo > intensidad ? 12 : 4));
    },
    offset(): { x: number; y: number } {
      const a = intensidad * 7;
      return { x: (Math.random() - 0.5) * 2 * a, y: (Math.random() - 0.5) * 2 * a };
    },
  };
}
