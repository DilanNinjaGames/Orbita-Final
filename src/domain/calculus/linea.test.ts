import { describe, expect, it } from 'vitest';
import {
  integralLineaAmbos,
  integralLineaSimpson,
  integralLineaTrapecio,
  parametrizarRuta,
} from './linea.js';
import type { CampoEscalar, Punto } from './tipos.js';

/**
 * Pruebas de la integral de línea ∫_C (k + c·‖∇f‖) ds contra
 * resultados ANALÍTICOS:
 *
 *  1. RECTA con f constante (∇f = 0):
 *       integral = k · L
 *  2. CIRCUNFERENCIA de radio R con f constante:
 *       integral = k · 2πR
 *  3. f(x, y) = a·x (gradiente constante (a, 0), ‖∇f‖ = |a|) sobre una
 *     recta horizontal de longitud L:
 *       integral = L · (k + c·|a|)
 *
 * Error relativo < 1e-4 con ≥ 100 subintervalos (Simpson exacto para
 * integrando constante; el error viene solo del re-muestreo, que es
 * exacto en estos casos).
 */
const K = 2;
const C = 1.5;
const H = 1e-4;

function circulo(cx: number, cy: number, R: number, n: number): Punto[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const ang = (2 * Math.PI * i) / n;
    return { x: cx + R * Math.cos(ang), y: cy + R * Math.sin(ang) };
  });
}

describe('parametrizarRuta', () => {
  it('re-muestrea la polilínea con nodos equiespaciados', () => {
    // Polilínea con segmentos de longitud muy desigual.
    const crudos: Punto[] = [
      { x: 0, y: 0 },
      { x: 3, y: 0 }, // largo 3
      { x: 3, y: 0.1 }, // largo 0.1
      { x: 3, y: 10.1 }, // largo 10
    ];
    const ruta = parametrizarRuta(crudos, 100);
    expect(ruta.puntos).toHaveLength(101);
    expect(ruta.longitud).toBeCloseTo(13.1, 10);
    // Nodos a distancia constante L/n.
    const ds = ruta.longitud / 100;
    for (let i = 1; i < 100; i++) {
      const d = ruta.longitudesAcum[i] - ruta.longitudesAcum[i - 1];
      expect(Math.abs(d - ds)).toBeLessThan(1e-9);
    }
  });

  it('ruta vacía o de un punto: longitud 0', () => {
    const ruta = parametrizarRuta([{ x: 5, y: 5 }], 50);
    expect(ruta.longitud).toBe(0);
  });
});

describe('integralLinea — trapecio y Simpson', () => {
  it('recta con f constante: integral = k·L (ambos métodos exactos)', () => {
    const f: CampoEscalar = () => 5; // ∇f = 0
    const ruta = parametrizarRuta(
      [
        { x: 0, y: 0 },
        { x: 200, y: 0 },
      ],
      100,
    );
    const esperado = K * 200;
    expect(Math.abs(integralLineaTrapecio(f, ruta, { k: K, c: C, h: H }) - esperado) / esperado)
      .toBeLessThan(1e-6);
    const { trapecio, simpson } = integralLineaAmbos(f, ruta, { k: K, c: C, h: H });
    expect(Math.abs(trapecio - esperado) / esperado).toBeLessThan(1e-6);
    expect(Math.abs(simpson - esperado) / esperado).toBeLessThan(1e-6);
  });

  it('circunferencia con f constante: integral = k·2πR', () => {
    const f: CampoEscalar = () => -3;
    const R = 120;
    const ruta = parametrizarRuta(circulo(400, 300, R, 720), 200);
    const esperado = K * 2 * Math.PI * R;
    const trapecio = integralLineaTrapecio(f, ruta, { k: K, c: C, h: H });
    const simpson = integralLineaSimpson(f, ruta, { k: K, c: C, h: H });
    expect(Math.abs(trapecio - esperado) / esperado).toBeLessThan(1e-4);
    expect(Math.abs(simpson - esperado) / esperado).toBeLessThan(1e-4);
  });

  it('f = a·x sobre recta horizontal: integral = L·(k + c·|a|)', () => {
    const a = 0.75; // ∇f = (a, 0), ‖∇f‖ = |a|
    const f: CampoEscalar = (x) => a * x;
    const L = 300;
    const ruta = parametrizarRuta(
      [
        { x: 0, y: 0 },
        { x: L, y: 0 },
      ],
      200,
    );
    const esperado = L * (K + C * Math.abs(a));
    const { trapecio, simpson } = integralLineaAmbos(f, ruta, { k: K, c: C, h: H });
    expect(Math.abs(trapecio - esperado) / esperado).toBeLessThan(1e-4);
    expect(Math.abs(simpson - esperado) / esperado).toBeLessThan(1e-4);
  });

  it('Simpson y trapecio convergen entre sí con integrando no constante', () => {
    // f = a·x + sen amplitud ⇒ ‖∇f‖ varía suavemente por la ruta.
    const f: CampoEscalar = (x, y) => 0.5 * x + 3 * Math.sin(0.02 * y);
    const ruta = parametrizarRuta(
      [
        { x: 50, y: 50 },
        { x: 500, y: 350 },
        { x: 800, y: 100 },
      ],
      400,
    );
    const { trapecio, simpson } = integralLineaAmbos(f, ruta, { k: K, c: C, h: H });
    // Integrando suave: ambos métodos deben estar de acuerdo al 0.1%.
    expect(Math.abs(trapecio - simpson) / simpson).toBeLessThan(1e-3);
  });
});
