import { describe, expect, it } from 'vitest';
import { gradiente, parcialX, parcialY } from './derivadas.js';
import type { CampoEscalar } from './tipos.js';

/**
 * Contraste con DERIVADAS ANALÍTICAS de f(x, y) = x²y + sen(y):
 *   ∂f/∂x = 2xy
 *   ∂f/∂y = x² + cos(y)
 *
 * Tolerancia: con h = 1e-4 el error de truncamiento de la diferencia
 * central es O(h²) = 1e-8 y el de redondeo O(ε/h) ≈ 2e-12, así que
 * 1e-6 es un margen holgado y aún significativo.
 */
const TOLERANCIA = 1e-6;
const H = 1e-4;

const f: CampoEscalar = (x, y) => x * x * y + Math.sin(y);

describe('parcialX — diferencia central vs analítica', () => {
  it('aproxima 2xy en una grilla de puntos', () => {
    for (let x = -2; x <= 2; x += 0.7) {
      for (let y = -2; y <= 2; y += 0.7) {
        const analitica = 2 * x * y;
        expect(parcialX(f, x, y, H)).toBeCloseTo(analitica, 6);
      }
    }
  });

  it('h=0.5 sigue capturando la tendencia (menor exactitud)', () => {
    // Con h grande el error crece: verificamos orden de magnitud correcto.
    const v = parcialX(f, 1, 1, 0.5);
    expect(Math.abs(v - 2)).toBeLessThan(0.2);
  });
});

describe('parcialY — diferencia central vs analítica', () => {
  it('aproxima x² + cos(y) en una grilla de puntos', () => {
    for (let x = -2; x <= 2; x += 0.7) {
      for (let y = -2; y <= 2; y += 0.7) {
        const analitica = x * x + Math.cos(y);
        expect(Math.abs(parcialY(f, x, y, H) - analitica)).toBeLessThan(TOLERANCIA);
      }
    }
  });
});

describe('gradiente', () => {
  it('componentes, magnitud y dirección correctos', () => {
    const x = 1.3;
    const y = -0.8;
    const gx = 2 * x * y;
    const gy = x * x + Math.cos(y);
    const g = gradiente(f, x, y, H);
    expect(Math.abs(g.gx - gx)).toBeLessThan(TOLERANCIA);
    expect(Math.abs(g.gy - gy)).toBeLessThan(TOLERANCIA);
    // ‖∇f‖ = √(gx² + gy²)
    expect(g.magnitud).toBeCloseTo(Math.hypot(gx, gy), 6);
    // dirección = atan2(gy, gx)
    expect(g.direccion).toBeCloseTo(Math.atan2(gy, gx), 6);
  });

  it('campo constante ⇒ gradiente nulo', () => {
    const g = gradiente(() => 7, 100, -50, H);
    expect(g.magnitud).toBeCloseTo(0, 6);
  });
});
