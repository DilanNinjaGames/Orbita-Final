/**
 * Editor de ruta de PLANIFICACIÓN.
 *
 * Dos modos:
 *  - 'nodos' (por defecto): 4–6 nodos de control colocados sobre la
 *    línea A→B, ARRASTRABLES (mouse o touch, hit radius 24 px). La
 *    curva es una Catmull-Rom (spline cúbica por tramos; equivalente
 *    local a Bézier) muestreada a ~150 puntos.
 *  - 'trazo': dibujo libre por arrastre.
 *
 * Al cambiar la ruta se llama `alCambiar(polilínea)` con debounce de
 * 80 ms para recalcular el costo en vivo sin saturar.
 */
import type { Punto } from '../domain/calculus/tipos.js';

export interface RutaEditor {
  /** Modo actual. */
  modo: 'nodos' | 'trazo';
  /** Polilínea muestreada actual (nodos) o el trazo crudo. */
  polilinea(): Punto[];
  /** Nodos de control (solo modo nodos). */
  nodos: Punto[];
  dibujar(ctx: CanvasRenderingContext2D, t: number, costoPorSegmento?: (number | null)[]): void;
  /** Procesa un pointerdown del canvas; true si lo consumió. */
  pointerDown(p: Punto): boolean;
  pointerMove(p: Punto): void;
  pointerUp(): void;
  setModo(m: 'nodos' | 'trazo'): void;
  limpiar(): void;
}

export function crearRutaEditor(
  a: Punto,
  b: Punto,
  alCambiar: (puntos: Punto[]) => void,
): RutaEditor {
  const HIT = 24;
  const MUESTRAS = 40; // por tramo

  // Nodos iniciales sobre la recta A→B (extremos fijos).
  const nInternos = 3;
  const nodos: Punto[] = [a];
  for (let i = 1; i <= nInternos; i++) {
    const t = i / (nInternos + 1);
    nodos.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  nodos.push(b);

  let modo: 'nodos' | 'trazo' = 'nodos';
  let arrastrandoNodo = -1;
  let dibujandoTrazo = false;
  let trazo: Punto[] = [];
  let debounce: number | undefined;

  /** Catmull-Rom: P(t) entre p1 y p2 con tangentes m1, m2. */
  function catmullRom(p0: Punto, p1: Punto, p2: Punto, p3: Punto, t: number): Punto {
    const t2 = t * t;
    const t3 = t2 * t;
    return {
      x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
      y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    };
  }

  function muestrear(): Punto[] {
    if (nodos.length < 2) return [];
    const puntos: Punto[] = [];
    for (let i = 0; i < nodos.length - 1; i++) {
      const p0 = nodos[Math.max(0, i - 1)];
      const p1 = nodos[i];
      const p2 = nodos[i + 1];
      const p3 = nodos[Math.min(nodos.length - 1, i + 2)];
      for (let s = 0; s < MUESTRAS; s++) {
        puntos.push(catmullRom(p0, p1, p2, p3, s / MUESTRAS));
      }
    }
    puntos.push(nodos[nodos.length - 1]);
    return puntos;
  }

  function notificar(): void {
    if (debounce !== undefined) window.clearTimeout(debounce);
    debounce = window.setTimeout(() => {
      alCambiar(modo === 'nodos' ? muestrear() : trazo);
    }, 80);
  }

  return {
    get modo(): 'nodos' | 'trazo' {
      return modo;
    },
    nodos,
    polilinea(): Punto[] {
      return modo === 'nodos' ? muestrear() : trazo;
    },
    setModo(m): void {
      modo = m;
      notificar();
    },
    limpiar(): void {
      trazo = [];
      // Reponer los nodos en línea recta.
      nodos.forEach((n, i) => {
        const t = i / (nodos.length - 1);
        n.x = a.x + (b.x - a.x) * t;
        n.y = a.y + (b.y - a.y) * t;
      });
      notificar();
    },
    pointerDown(p): boolean {
      if (modo === 'trazo') {
        dibujandoTrazo = true;
        trazo = [p];
        notificar();
        return true;
      }
      // Nodo más cercano dentro del hit radius.
      for (let i = 0; i < nodos.length; i++) {
        if (Math.hypot(nodos[i].x - p.x, nodos[i].y - p.y) < HIT) {
          // Los extremos (A y B) no se mueven.
          if (i === 0 || i === nodos.length - 1) return true;
          arrastrandoNodo = i;
          return true;
        }
      }
      return false;
    },
    pointerMove(p): void {
      if (modo === 'trazo' && dibujandoTrazo) {
        const ultimo = trazo[trazo.length - 1];
        if (!ultimo || Math.hypot(p.x - ultimo.x, p.y - ultimo.y) > 4) {
          trazo.push(p);
          notificar();
        }
        return;
      }
      if (arrastrandoNodo >= 0) {
        nodos[arrastrandoNodo].x = p.x;
        nodos[arrastrandoNodo].y = p.y;
        notificar();
      }
    },
    pointerUp(): void {
      arrastrandoNodo = -1;
      dibujandoTrazo = false;
    },
    dibujar(ctx, _t, costoPorSegmento): void {
      if (modo === 'trazo') {
        if (trazo.length >= 2) {
          ctx.strokeStyle = 'rgba(255,255,255,0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(trazo[0].x, trazo[0].y);
          for (const p of trazo) ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        return;
      }
      // Curva por segmentos, coloreada por consumo si hay datos.
      const puntos = muestrear();
      if (puntos.length < 2) return;
      for (let i = 0; i < puntos.length - 1; i++) {
        const costo = costoPorSegmento?.[i] ?? 0;
        ctx.strokeStyle = colorCosto(costo);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(puntos[i].x, puntos[i].y);
        ctx.lineTo(puntos[i + 1].x, puntos[i + 1].y);
        ctx.stroke();
      }
      // Nodos de control.
      for (let i = 0; i < nodos.length; i++) {
        const n = nodos[i];
        ctx.fillStyle = i === 0 || i === nodos.length - 1 ? 'rgba(127,255,212,0.9)' : 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.arc(n.x, n.y, i === 0 || i === nodos.length - 1 ? 7 : 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    },
  };
}

/** Verde (barato) / amarillo / rojo (caro) según t en [0,1]. */
export function colorCosto(t: number): string {
  if (t < 0.33) return 'rgba(80,255,140,0.85)';
  if (t < 0.66) return 'rgba(255,220,80,0.9)';
  return 'rgba(255,90,70,0.95)';
}
