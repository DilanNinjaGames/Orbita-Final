/**
 * Curvas de nivel NEÓN sobre la malla del campo f(x, y).
 *
 * Algoritmo MARCHING SQUARES: para cada celda de la malla se mira el
 * signo de (valor − iso) en las 4 esquinas, se genera un código de 4
 * bits y se interpola linealmente el borde donde la isolínea cruza.
 * Es el análogo 2D del marching cubes y se puede explicar en un
 * minuto en la defensa.
 *
 * Se trazan ~8 isolíneas entre los percentiles 10–90 de la malla,
 * con doble trazo (halo ancho translúcido + línea fina) para el
 * efecto neón. Se recalcula solo junto al mapa de calor.
 */
import type { Malla } from '../domain/calculus/tipos.js';

export interface CurvasNivel {
  dibujar(ctx: CanvasRenderingContext2D, t: number): void;
}

/** Pinta las isolíneas de la malla en un canvas offscreen. */
export function crearCurvasNivel(malla: Malla, ancho: number, alto: number): CurvasNivel {
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d')!;

  const planos = malla.valores.flat();
  const ordenados = [...planos].sort((a, b) => a - b);
  const niveles: number[] = [];
  const N_ISOS = 8;
  for (let i = 1; i <= N_ISOS; i++) {
    niveles.push(ordenados[Math.floor((i / (N_ISOS + 1)) * ordenados.length)]);
  }

  const paso = malla.paso;
  // Interpolación del cruce en un borde de la celda.
  const interp = (v0: number, v1: number, iso: number): number => (iso - v0) / (v1 - v0 || 1);

  for (let idx = 0; idx < niveles.length; idx++) {
    const iso = niveles[idx];
    // Color neón alternando cian/magenta según el nivel.
    const color = idx % 2 === 0 ? 'rgba(80,240,255,' : 'rgba(255,120,255,';
    // Paso 1: halo.
    trazar(iso, `${color}0.10)`, 6, 18);
    // Paso 2: línea fina.
    trazar(iso, `${color}0.55)`, 1.4, 8);
  }

  function trazar(iso: number, estilo: string, anchoLinea: number, blur: number): void {
    ctx.strokeStyle = estilo;
    ctx.lineWidth = anchoLinea;
    ctx.shadowBlur = blur;
    ctx.shadowColor = estilo;
    ctx.beginPath();
    for (let fila = 0; fila < malla.filas - 1; fila++) {
      for (let col = 0; col < malla.columnas - 1; col++) {
        const v00 = malla.valores[fila][col];
        const v10 = malla.valores[fila][col + 1];
        const v01 = malla.valores[fila + 1][col];
        const v11 = malla.valores[fila + 1][col + 1];
        // Código de 4 bits: esquina (arriba-izq, arriba-der, abajo-der, abajo-izq).
        let code = 0;
        if (v00 < iso) code |= 1;
        if (v10 < iso) code |= 2;
        if (v11 < iso) code |= 4;
        if (v01 < iso) code |= 8;
        if (code === 0 || code === 15) continue;
        const x0 = (col) * paso;
        const y0 = (fila) * paso;
        // Puntos de cruce en los 4 bordes de la celda.
        const arriba = { x: x0 + interp(v00, v10, iso) * paso, y: y0 };
        const abajo = { x: x0 + interp(v01, v11, iso) * paso, y: y0 + paso };
        const izq = { x: x0, y: y0 + interp(v00, v01, iso) * paso };
        const der = { x: x0 + paso, y: y0 + interp(v10, v11, iso) * paso };
        // Casos (segmentos por combinación de bordes; el código y su
        // complemento generan el mismo segmento).
        const segmentos: [ { x: number; y: number }, { x: number; y: number } ][] = [];
        if (code === 1 || code === 14) segmentos.push([izq, arriba]);
        if (code === 2 || code === 13) segmentos.push([arriba, der]);
        if (code === 4 || code === 11) segmentos.push([der, abajo]);
        if (code === 8 || code === 7) segmentos.push([abajo, izq]);
        if (code === 3 || code === 12) segmentos.push([izq, der]);
        if (code === 6 || code === 9) segmentos.push([arriba, abajo]);
        if (code === 5) segmentos.push([izq, arriba], [der, abajo]); // caso silla
        if (code === 10) segmentos.push([arriba, der], [abajo, izq]); // caso silla
        for (const [a, b] of segmentos) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  return {
    dibujar(ctx: CanvasRenderingContext2D, _t: number): void {
      ctx.drawImage(canvas, 0, 0);
      void _t;
    },
  };
}
