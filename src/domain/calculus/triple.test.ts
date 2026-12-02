import { describe, expect, it } from 'vitest';
import {
  construirDensidad,
  radiacionMonteCarlo,
  radiacionRiemann,
  volumenBola,
} from './triple.js';
import type { Nebulosa } from './tipos.js';

/**
 * Contrastes analíticos de la integral triple ∭_bola ρ dV:
 *
 *  1. Densidad CONSTANTE ρ₀: resultado exacto = ρ₀ · (4/3)πR³
 *     (volumen de la esfera). Error relativo < 1e-2 con malla moderada.
 *  2. GAUSSIANA 3D: ∭_{R³} A·e^{−‖p‖²/2σ²} dV = A·(2π)^{3/2}·σ³.
 *     Con R ≥ 5σ la bola captura > 99.99% de la masa, así que la
 *     integral esférica debe acercarse al valor total con 5% de margen.
 *  3. MONTE CARLO vs RIEMANN: ambos estiman la misma integral; con
 *     N = 20000 y semilla fija deben coincidir dentro del 5%.
 */
const OPTR = { nr: 40, nTheta: 40, nPhi: 40 };

describe('radiacionRiemann', () => {
  it('densidad constante: ∭ ρ₀ dV = ρ₀·(4/3)πR³', () => {
    const rho0 = 0.8;
    const R = 50;
    const densidad = () => rho0;
    const resultado = radiacionRiemann(densidad, 300, 300, 0, R, OPTR);
    const exacto = rho0 * (4 / 3) * Math.PI * R ** 3;
    expect(Math.abs(resultado - exacto) / exacto).toBeLessThan(1e-2);
  });

  it('la malla más fina converge al valor exacto', () => {
    const rho0 = 1.7;
    const R = 30;
    const gruesa = radiacionRiemann(() => rho0, 0, 0, 0, R, { nr: 10, nTheta: 10, nPhi: 10 });
    const fina = radiacionRiemann(() => rho0, 0, 0, 0, R, { nr: 60, nTheta: 60, nPhi: 60 });
    const exacto = rho0 * (4 / 3) * Math.PI * R ** 3;
    const errorGrueso = Math.abs(gruesa - exacto);
    const errorFino = Math.abs(fina - exacto);
    // Refinar la malla debe reducir el error (convergencia monótona razonable).
    expect(errorFino).toBeLessThan(errorGrueso + 1e-12);
  });

  it('gaussiana 3D con R ≥ 5σ ≈ A·(2π)^{3/2}·σ³ (masa total)', () => {
    const A = 4;
    const sigma = 20;
    const R = 5 * sigma; // captura ~99.9997% de la masa
    const nebulosa: Nebulosa[] = [{ x: 0, y: 0, amplitud: A, sigma }];
    const densidad = construirDensidad(nebulosa);
    const resultado = radiacionRiemann(densidad, 0, 0, 0, R, { nr: 60, nTheta: 50, nPhi: 50 });
    const exacto = A * Math.pow(2 * Math.PI, 1.5) * sigma ** 3;
    expect(Math.abs(resultado - exacto) / exacto).toBeLessThan(0.05);
  });

  it('fuera de la nebulosa (escudo lejano) la radiación es ~0', () => {
    const densidad = construirDensidad([{ x: 1000, y: 1000, amplitud: 5, sigma: 50 }]);
    const resultado = radiacionRiemann(densidad, 0, 0, 0, 40, { nr: 20, nTheta: 20, nPhi: 20 });
    expect(resultado).toBeLessThan(1e-6);
  });
});

describe('radiacionMonteCarlo', () => {
  it('densidad constante: coincide con ρ·(4/3)πR³ dentro del 5%', () => {
    const rho0 = 0.8;
    const R = 50;
    const resultado = radiacionMonteCarlo(() => rho0, 0, 0, 0, R, {
      muestras: 20000,
      semilla: 42,
    });
    const exacto = rho0 * (4 / 3) * Math.PI * R ** 3;
    expect(Math.abs(resultado - exacto) / exacto).toBeLessThan(0.05);
  });

  it('converge al valor de Riemann (gaussiana) dentro del 5%', () => {
    const nebulosas: Nebulosa[] = [{ x: 0, y: 0, amplitud: 4, sigma: 30 }];
    const densidad = construirDensidad(nebulosas);
    const R = 60;
    const riemann = radiacionRiemann(densidad, 0, 0, 0, R, { nr: 50, nTheta: 50, nPhi: 50 });
    const mc = radiacionMonteCarlo(densidad, 0, 0, 0, R, { muestras: 30000, semilla: 7 });
    expect(Math.abs(mc - riemann) / riemann).toBeLessThan(0.05);
  });

  it('determinista: misma semilla ⇒ mismo resultado', () => {
    const densidad = construirDensidad([{ x: 0, y: 0, amplitud: 3, sigma: 25 }]);
    const a = radiacionMonteCarlo(densidad, 0, 0, 0, 50, { muestras: 5000, semilla: 123 });
    const b = radiacionMonteCarlo(densidad, 0, 0, 0, 50, { muestras: 5000, semilla: 123 });
    expect(a).toBe(b);
  });
});

describe('volumenBola', () => {
  it('V = (4/3)πR³', () => {
    expect(volumenBola(1)).toBeCloseTo((4 / 3) * Math.PI, 12);
    expect(volumenBola(2)).toBeCloseTo(8 * (4 / 3) * Math.PI, 12);
  });
});

describe('construirDensidad', () => {
  it('máximo en el centro de la nebulosa, decae con la distancia', () => {
    const densidad = construirDensidad([{ x: 100, y: 100, amplitud: 2, sigma: 40 }]);
    const centro = densidad(100, 100, 0);
    expect(centro).toBeCloseTo(2, 12);
    expect(densidad(200, 100, 0)).toBeLessThan(centro);
  });

  it('suma de dos nebulosas: aditividad', () => {
    const d1 = construirDensidad([{ x: 0, y: 0, amplitud: 2, sigma: 40 }]);
    const d2 = construirDensidad([{ x: 500, y: 0, amplitud: 3, sigma: 60 }]);
    const dAmbas = construirDensidad([
      { x: 0, y: 0, amplitud: 2, sigma: 40 },
      { x: 500, y: 0, amplitud: 3, sigma: 60 },
    ]);
    const px = 250;
    expect(dAmbas(px, 30, 0)).toBeCloseTo(d1(px, 30, 0) + d2(px, 30, 0), 12);
  });
});
