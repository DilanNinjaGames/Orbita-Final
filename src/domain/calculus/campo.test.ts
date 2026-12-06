import { describe, expect, it } from 'vitest';
import { construirCampo, evaluarCampo, EPSILON, muestrearMalla } from './campo.js';

describe('construirCampo (potencial de fuentes)', () => {
  it('se hace más negativo al acercarse a la masa (una sola fuente)', () => {
    const f = construirCampo([{ x: 500, y: 400, masa: 1000, tipo: 'agujero' }]);
    const cerca = f(520, 400);
    const media = f(700, 400);
    const lejos = f(1500, 400);
    expect(cerca).toBeLessThan(media);
    expect(media).toBeLessThan(lejos);
    expect(lejos).toBeLessThan(0);
  });

  it('en el centro exacto vale −M/ε (regularización, sin infinito)', () => {
    const M = 800;
    const f = construirCampo([{ x: 0, y: 0, masa: M, tipo: 'agujero' }]);
    expect(f(0, 0)).toBeCloseTo(-M / EPSILON, 10);
    expect(Number.isFinite(f(0, 0))).toBe(true);
  });

  it('masa 0 no aporta: el campo es idénticamente 0', () => {
    const f = construirCampo([{ x: 100, y: 100, masa: 0, tipo: 'agujero' }]);
    expect(f(0, 0)).toBe(0);
    expect(f(100, 100)).toBe(0);
  });

  it('la componente magnética es suave y acotada', () => {
    const f = construirCampo([{ x: 0, y: 0, masa: 500, tipo: 'magnetico' }]);
    for (let x = 0; x < 2000; x += 137) {
      for (let y = 0; y < 2000; y += 173) {
        expect(Math.abs(f(x, y))).toBeLessThanOrEqual(500);
      }
    }
  });

  it('suma de fuentes: dos agujeros equivalen a la suma de sus campos', () => {
    const fA = construirCampo([{ x: 200, y: 200, masa: 300, tipo: 'agujero' }]);
    const fB = construirCampo([{ x: 800, y: 600, masa: 700, tipo: 'agujero' }]);
    const fAB = construirCampo([
      { x: 200, y: 200, masa: 300, tipo: 'agujero' },
      { x: 800, y: 600, masa: 700, tipo: 'agujero' },
    ]);
    expect(fAB(500, 400)).toBeCloseTo(fA(500, 400) + fB(500, 400), 12);
  });

  // ── Nuevas pruebas: tipo 'roca' (colina gaussiana) ──────────────────────
  it("tipo 'roca': máximo en el centro vale exactamente h (masa)", () => {
    const h = 100, sigma = 80;
    const f = construirCampo([{ x: 0, y: 0, masa: h, tipo: 'roca', sigma }]);
    expect(f(0, 0)).toBeCloseTo(h, 10);
  });

  it("tipo 'roca': a 1σ vale h·exp(−0.5) ≈ 0.6065·h", () => {
    const h = 100, sigma = 80;
    const f = construirCampo([{ x: 0, y: 0, masa: h, tipo: 'roca', sigma }]);
    expect(f(sigma, 0)).toBeCloseTo(h * Math.exp(-0.5), 6);
  });

  it("tipo 'roca': a 4σ el valor es prácticamente 0 (< 0.001·h)", () => {
    const h = 100, sigma = 80;
    const f = construirCampo([{ x: 0, y: 0, masa: h, tipo: 'roca', sigma }]);
    expect(f(4 * sigma, 0)).toBeLessThan(h * 0.001);
  });

  it("tipo 'roca': la colina es positiva (eleva f, no la hunde)", () => {
    const f0 = construirCampo([]);
    const fR = construirCampo([{ x: 300, y: 300, masa: 150, tipo: 'roca', sigma: 70 }]);
    expect(fR(300, 300)).toBeGreaterThan(f0(300, 300));
  });

  it("tipo 'roca': sin sigma usa EPSILON como dispersión (no falla)", () => {
    // sigma omitido → usa default EPSILON=50
    const f = construirCampo([{ x: 0, y: 0, masa: 100, tipo: 'roca' }]);
    expect(Number.isFinite(f(0, 0))).toBe(true);
    expect(f(0, 0)).toBeCloseTo(100, 10);
  });
});

describe('evaluarCampo', () => {
  it('evalúa f en el punto dado', () => {
    const f = construirCampo([{ x: 0, y: 0, masa: 100, tipo: 'agujero' }]);
    expect(evaluarCampo(f, { x: 0, y: 0 })).toBe(f(0, 0));
  });
});

describe('muestrearMalla', () => {
  it('dimensiones correctas para la región pedida', () => {
    const f = construirCampo([{ x: 480, y: 320, masa: 100, tipo: 'agujero' }]);
    const malla = muestrearMalla(f, 0, 0, 1000, 640, 16);
    expect(malla.columnas).toBe(Math.floor(1000 / 16) + 1);
    expect(malla.filas).toBe(Math.floor(640 / 16) + 1);
    expect(malla.valores.length).toBe(malla.filas);
    expect(malla.valores[0].length).toBe(malla.columnas);
  });

  it('el valor muestreado coincide con la evaluación directa', () => {
    const f = construirCampo([{ x: 300, y: 300, masa: 900, tipo: 'agujero' }]);
    const malla = muestrearMalla(f, 0, 0, 400, 400, 40);
    const col = 5, fila = 7;
    expect(malla.valores[fila][col]).toBeCloseTo(f(5 * 40, 7 * 40), 12);
  });
});
