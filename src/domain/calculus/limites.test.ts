import { describe, expect, it } from 'vitest';
import { esPortal, estimarLimite } from './limites.js';
import type { CampoEscalar } from './tipos.js';

/**
 * Límites clásicos de varias variables (contraste analítico):
 *
 *  1. g(x, y) = x²y/(x²+y²)          → 0 al acercarse a (0,0)
 *     (|x²y| ≤ |y|·(x²+y²) ⇒ acotado por la distancia)
 *  2. g(x, y) = xy/(x²+y²)           NO EXISTE: por la recta y=x vale 1/2
 *     y por la recta y=0 vale 0.
 *  3. g(x, y) = 1/(x²+y²)            DIVERGE a +∞ en (0,0).
 */
const D = 1e-9; // para evitar dividir por 0 exactamente en el origen

describe('estimarLimite — tres clásicos', () => {
  it('(x²y)/(x²+y²) → 0: el límite EXISTE y vale 0', () => {
    const g: CampoEscalar = (x, y) => (x * x * y) / (x * x + y * y + D);
    const res = estimarLimite(g, 0, 0);
    expect(res.tipo).toBe('existe');
    if (res.tipo === 'existe') expect(Math.abs(res.valor)).toBeLessThan(1e-3);
  });

  it('(xy)/(x²+y²): NO EXISTE (depende de la trayectoria)', () => {
    const g: CampoEscalar = (x, y) => (x * y) / (x * x + y * y + D);
    const res = estimarLimite(g, 0, 0);
    expect(res.tipo).toBe('noExiste');
    if (res.tipo === 'noExiste') {
      // Las trayectorias capturan valores distintos (recta 45°: 1/2, eje: 0).
      const valores = res.valoresPorTrayectoria.map((t) => t.valor);
      const max = Math.max(...valores);
      const min = Math.min(...valores);
      expect(max - min).toBeGreaterThan(1e-3);
    }
  });

  it('1/(x²+y²): DIVERGE en el origen', () => {
    const g: CampoEscalar = (x, y) => 1 / (x * x + y * y + D);
    const res = estimarLimite(g, 0, 0);
    expect(res.tipo).toBe('diverge');
  });

  it('límite no centrado en el origen: (x²y)/(x²+y²) desplazado a (1,1)', () => {
    // h(u,v) = ((u-1)²(v-1))/((u-1)²+(v-1)²) → 0 cuando (u,v)→(1,1)
    const g: CampoEscalar = (u, v) => {
      const x = u - 1;
      const y = v - 1;
      return (x * x * y) / (x * x + y * y + D);
    };
    const res = estimarLimite(g, 1, 1);
    expect(res.tipo).toBe('existe');
  });
});

describe('esPortal — discontinuidad evitable', () => {
  it('detecta portal cuando el límite existe pero g no está definida', () => {
    // g(x,y) = x²y/(x²+y²) salvo en (0,0), donde explícitamente NaN.
    const g: CampoEscalar = (x, y) => {
      if (x === 0 && y === 0) return NaN;
      return (x * x * y) / (x * x + y * y);
    };
    const portal = esPortal(g, 0, 0);
    expect(portal).not.toBeNull();
    if (portal) expect(Math.abs(portal.valor)).toBeLessThan(1e-3);
  });

  it('una función definida en el punto NO es portal', () => {
    const g: CampoEscalar = (x, y) => (x * x * y) / (x * x + y * y + D);
    expect(esPortal(g, 0, 0)).toBeNull();
  });

  it('una singularidad divergente NO es portal (es zona inestable)', () => {
    const g: CampoEscalar = (x, y) => (x === 0 && y === 0 ? NaN : 1 / (x * x + y * y));
    expect(esPortal(g, 0, 0)).toBeNull();
  });
});
