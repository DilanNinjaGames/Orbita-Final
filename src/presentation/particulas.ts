/**
 * Sistema de partículas con POOL fijo.
 *
 * Uso: estela de la nave, explosión al ser absorbida y llegada al
 * portal. El pool evita alocaciones por frame (600 partículas
 * precreadas). Dibujo con globalCompositeOperation='lighter'
 * (aditivo) para el brillo.
 */
export interface Particulas {
  /** Emite desde una posición con velocidad base y color. */
  emitir(opts: Emitir): void;
  explosión(x: number, y: number): void;
  llegadaPortal(x: number, y: number): void;
  estela(x: number, y: number, vx: number, vy: number, velocidad: number): void;
  actualizarYdibujar(ctx: CanvasRenderingContext2D, dt: number): void;
}

export interface Emitir {
  x: number;
  y: number;
  cantidad: number;
  /** Velocidad inicial aleatoria en un cono (vx, vy ± dispersion). */
  vx: number;
  vy: number;
  dispersion: number;
  vida: number; // segundos
  tamano: number;
  color: string; // 'r,g,b' para rgba()
}

const MAX = 600;

interface Particula {
  viva: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  vida: number;
  vidaMax: number;
  tamano: number;
  color: string;
}

export function crearParticulas(reducirEfectos: () => boolean): Particulas {
  const pool: Particula[] = Array.from({ length: MAX }, () => ({
    viva: false, x: 0, y: 0, vx: 0, vy: 0, vida: 0, vidaMax: 1, tamano: 2, color: '255,255,255',
  }));
  let cursor = 0;

  const factor = (): number => (reducirEfectos() ? 0.3 : 1);

  function spawn(e: Emitir): void {
    const n = Math.max(1, Math.round(e.cantidad * factor()));
    for (let i = 0; i < n; i++) {
      const p = pool[cursor];
      cursor = (cursor + 1) % MAX;
      p.viva = true;
      p.x = e.x;
      p.y = e.y;
      p.vx = e.vx + (Math.random() - 0.5) * e.dispersion;
      p.vy = e.vy + (Math.random() - 0.5) * e.dispersion;
      p.vidaMax = e.vida * (0.6 + Math.random() * 0.8);
      p.vida = p.vidaMax;
      p.tamano = e.tamano * (0.6 + Math.random() * 0.8);
      p.color = e.color;
    }
  }

  return {
    emitir: spawn,
    explosión(x, y): void {
      spawn({ x, y, cantidad: 90, vx: 0, vy: 0, dispersion: 320, vida: 1.1, tamano: 3.5, color: '255,180,60' });
      spawn({ x, y, cantidad: 40, vx: 0, vy: 0, dispersion: 160, vida: 0.7, tamano: 2.5, color: '255,80,40' });
    },
    llegadaPortal(x, y): void {
      spawn({ x, y, cantidad: 50, vx: 0, vy: -30, dispersion: 120, vida: 0.9, tamano: 3, color: '120,255,220' });
    },
    estela(x, y, vx, vy, velocidad): void {
      const proporcion = Math.min(1, velocidad / 300);
      spawn({
        x: x - vx * 0.02,
        y: y - vy * 0.02,
        cantidad: Math.round(1 + 3 * proporcion),
        vx: -vx * 0.15,
        vy: -vy * 0.15,
        dispersion: 40,
        vida: 0.45,
        tamano: 2.2,
        color: '140,200,255',
      });
    },
    actualizarYdibujar(ctx, dt): void {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of pool) {
        if (!p.viva) continue;
        p.vida -= dt;
        if (p.vida <= 0) {
          p.viva = false;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.97;
        p.vy *= 0.97;
        const alfa = Math.max(0, p.vida / p.vidaMax);
        ctx.fillStyle = `rgba(${p.color},${alfa.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.tamano * alfa + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
  };
}
