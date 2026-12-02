/**
 * Fondo: campo de estrellas con PARPADEO y PARALAJE.
 *
 * 3 capas de profundidad; cada estrella tiene fase de parpadeo
 * aleatoria (opacidad sinusoidal) y su desplazamiento con el mouse
 * es proporcional a su profundidad (paralaje). Generadas con el LCG
 * determinista del domain (semilla por nivel) para que el fondo sea
 * reproducible. Dibujo barato: fillRect de 1–3 px por estrella.
 */
import { crearLCG } from '../domain/calculus/triple.js';

export interface Estrellas {
  dibujar(ctx: CanvasRenderingContext2D, ancho: number, alto: number, mouse: { x: number; y: number }, t: number): void;
}

interface Estrella {
  x: number; // 0..1 relativo
  y: number;
  depth: number; // 0 (lejos) … 1 (cerca)
  fase: number;
  periodo: number; // segundos
  tamano: number;
}

const CAPAS = [0.25, 0.55, 1]; // profundidades
const TOTAL_POR_CAPA = 80;

export function crearEstrellas(semilla: number, reducirEfectos: () => boolean): Estrellas {
  const aleatorio = crearLCG(semilla);
  const estrellas: Estrella[] = [];
  for (const depth of CAPAS) {
    for (let i = 0; i < TOTAL_POR_CAPA; i++) {
      estrellas.push({
        x: aleatorio(),
        y: aleatorio(),
        depth,
        fase: aleatorio() * Math.PI * 2,
        periodo: 1.5 + aleatorio() * 3,
        tamano: depth > 0.8 ? 2.5 : depth > 0.4 ? 1.8 : 1.2,
      });
    }
  }

  return {
    dibujar(ctx, ancho, alto, mouse, t): void {
      ctx.fillStyle = '#05060f';
      ctx.fillRect(0, 0, ancho, alto);
      const parallax = reducirEfectos() ? 0 : 1;
      for (const est of estrellas) {
        // Paralaje: el mouse (normalizado a −0.5..0.5) desplaza según
        // la profundidad, máximo 12 px en la capa cercana.
        const ox = (mouse.x - 0.5) * 24 * est.depth * parallax;
        const oy = (mouse.y - 0.5) * 24 * est.depth * parallax;
        const alfa = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin((t / est.periodo) * Math.PI * 2 + est.fase));
        ctx.globalAlpha = alfa * (0.4 + 0.6 * est.depth);
        ctx.fillStyle = est.depth > 0.8 ? '#cfe0ff' : '#9fb0d9';
        const px = est.x * ancho - ox;
        const py = est.y * alto - oy;
        ctx.fillRect(px, py, est.tamano, est.tamano);
      }
      ctx.globalAlpha = 1;
    },
  };
}
