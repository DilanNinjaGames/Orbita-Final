/**
 * Editor de ruta de PLANIFICACIÓN.
 *
 * Modos:
 *  - 'nodos' (defecto): nodos Catmull-Rom arrastrables.
 *    - Los extremos A y B son fijos.
 *    - Clic sobre la CURVA (a < 20 px) inserta un nodo si
 *      el total < maxNodos. Cursor cambia a 'copy' al acercarse.
 *  - 'trazo': dibujo libre por arrastre.
 *
 * Al cambiar la ruta se llama `alCambiar(polilínea)` con debounce 80 ms.
 */
import type { Punto } from '../domain/calculus/tipos.js';

export interface RutaEditor {
  get modo(): 'nodos' | 'trazo';
  polilinea(): Punto[];
  nodos: Punto[];
  dibujar(ctx: CanvasRenderingContext2D, t: number, costoPorSegmento?: (number | null)[]): void;
  pointerDown(p: Punto): boolean;
  pointerMove(p: Punto): void;
  pointerUp(): void;
  setModo(m: 'nodos' | 'trazo'): void;
  limpiar(): void;
  /** Cursor sugerido según la posición del puntero. */
  cursorParaPunto(p: Punto): 'default' | 'grab' | 'copy' | 'crosshair';
}

export function crearRutaEditor(
  a: Punto,
  b: Punto,
  alCambiar: (puntos: Punto[]) => void,
  maxNodos = 6,
): RutaEditor {
  const HIT = 24;        // radio para agarrar un nodo existente
  const HIT_CURVA = 20;  // radio para insertar nodo sobre la curva
  const MUESTRAS = 40;   // segmentos Catmull-Rom por tramo

  // Nodos iniciales sobre la recta A→B (extremos fijos).
  const nInternos = Math.max(1, Math.min(maxNodos - 2, 3));
  const nodos: Punto[] = [{ ...a }];
  for (let i = 1; i <= nInternos; i++) {
    const t = i / (nInternos + 1);
    nodos.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  nodos.push({ ...b });

  let modo: 'nodos' | 'trazo' = 'nodos';
  let arrastrandoNodo = -1;
  let dibujandoTrazo = false;
  let trazo: Punto[] = [];
  let debounce: number | undefined;

  // ── Catmull-Rom ────────────────────────────────────────────────────────────
  function catmullRom(p0: Punto, p1: Punto, p2: Punto, p3: Punto, tt: number): Punto {
    const t2 = tt * tt, t3 = t2 * tt;
    return {
      x: 0.5 * (2*p1.x + (-p0.x+p2.x)*tt + (2*p0.x-5*p1.x+4*p2.x-p3.x)*t2 + (-p0.x+3*p1.x-3*p2.x+p3.x)*t3),
      y: 0.5 * (2*p1.y + (-p0.y+p2.y)*tt + (2*p0.y-5*p1.y+4*p2.y-p3.y)*t2 + (-p0.y+3*p1.y-3*p2.y+p3.y)*t3),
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

  /**
   * Busca el punto de la polilínea Catmull-Rom más cercano a p.
   * Devuelve {dist, segmento (índice en nodos para insertar después)}.
   */
  function puntoMasCercanoEnCurva(p: Punto): { dist: number; insertarDespues: number } {
    const puntos = muestrear();
    let minDist = Infinity;
    let mejorI = 0;
    for (let i = 0; i < puntos.length; i++) {
      const d = Math.hypot(puntos[i].x - p.x, puntos[i].y - p.y);
      if (d < minDist) { minDist = d; mejorI = i; }
    }
    // Calcula en qué tramo de nodos cae el índice de la polilínea.
    const segmento = Math.min(
      nodos.length - 2,
      Math.floor(mejorI / MUESTRAS),
    );
    return { dist: minDist, insertarDespues: segmento };
  }

  function notificar(): void {
    if (debounce !== undefined) window.clearTimeout(debounce);
    debounce = window.setTimeout(() => {
      alCambiar(modo === 'nodos' ? muestrear() : trazo);
    }, 80);
  }

  // ── Interfaz pública ───────────────────────────────────────────────────────
  return {
    get modo(): 'nodos' | 'trazo' { return modo; },
    nodos,

    polilinea(): Punto[] {
      return modo === 'nodos' ? muestrear() : trazo;
    },

    setModo(m): void { modo = m; notificar(); },

    limpiar(): void {
      trazo = [];
      // Reponer nodos internos en línea recta, conservando A y B.
      const n = nodos.length;
      for (let i = 1; i < n - 1; i++) {
        const t = i / (n - 1);
        nodos[i].x = a.x + (b.x - a.x) * t;
        nodos[i].y = a.y + (b.y - a.y) * t;
      }
      notificar();
    },

    pointerDown(p): boolean {
      if (modo === 'trazo') {
        dibujandoTrazo = true; trazo = [p]; notificar(); return true;
      }
      // 1. ¿Sobre un nodo existente?
      for (let i = 0; i < nodos.length; i++) {
        if (Math.hypot(nodos[i].x - p.x, nodos[i].y - p.y) < HIT) {
          if (i !== 0 && i !== nodos.length - 1) arrastrandoNodo = i;
          return true;
        }
      }
      // 2. ¿Sobre la curva? → insertar nodo si hay espacio.
      if (nodos.length < maxNodos) {
        const { dist, insertarDespues } = puntoMasCercanoEnCurva(p);
        if (dist < HIT_CURVA) {
          // Insertar nuevo nodo entre insertarDespues e insertarDespues+1.
          nodos.splice(insertarDespues + 1, 0, { x: p.x, y: p.y });
          arrastrandoNodo = insertarDespues + 1;
          notificar();
          return true;
        }
      }
      return false;
    },

    pointerMove(p): void {
      if (modo === 'trazo' && dibujandoTrazo) {
        const ultimo = trazo[trazo.length - 1];
        if (!ultimo || Math.hypot(p.x - ultimo.x, p.y - ultimo.y) > 4) {
          trazo.push(p); notificar();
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

    cursorParaPunto(p): 'default' | 'grab' | 'copy' | 'crosshair' {
      if (modo === 'trazo') return 'crosshair';
      for (let i = 1; i < nodos.length - 1; i++) {
        if (Math.hypot(nodos[i].x - p.x, nodos[i].y - p.y) < HIT) return 'grab';
      }
      if (nodos.length < maxNodos) {
        const { dist } = puntoMasCercanoEnCurva(p);
        if (dist < HIT_CURVA) return 'copy';
      }
      return 'default';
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
      const puntos = muestrear();
      if (puntos.length < 2) return;
      // Curva coloreada por costo.
      for (let i = 0; i < puntos.length - 1; i++) {
        ctx.strokeStyle = colorCosto(costoPorSegmento?.[i] ?? 0);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(puntos[i].x, puntos[i].y);
        ctx.lineTo(puntos[i + 1].x, puntos[i + 1].y);
        ctx.stroke();
      }
      // Nodos de control.
      for (let i = 0; i < nodos.length; i++) {
        const n = nodos[i];
        const esBorde = i === 0 || i === nodos.length - 1;
        ctx.fillStyle = esBorde ? 'rgba(127,255,212,0.9)' : 'rgba(255,255,255,0.9)';
        ctx.shadowBlur = esBorde ? 10 : 0;
        ctx.shadowColor = 'rgba(127,255,212,0.8)';
        ctx.beginPath();
        ctx.arc(n.x, n.y, esBorde ? 8 : 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      // Indicador de capacidad de nodos.
      if (nodos.length < maxNodos) {
        ctx.fillStyle = 'rgba(200,220,255,0.55)';
        ctx.font = '11px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`+nodo (clic en curva) ${nodos.length}/${maxNodos}`, 12, 20);
      }
    },
  };
}

/** Verde / amarillo / rojo según fracción del integrando en [0,1]. */
export function colorCosto(t: number): string {
  if (t < 0.33) return 'rgba(80,255,140,0.85)';
  if (t < 0.66) return 'rgba(255,220,80,0.9)';
  return 'rgba(255,90,70,0.95)';
}
