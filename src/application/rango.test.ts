import { describe, expect, it } from 'vitest';
import { calcularRango, PESOS_POR_DEFECTO, UMBRALES_POR_DEFECTO } from './rango.js';

describe('calcularRango (60% combustible + 40% escudo)', () => {
  it('partida perfecta: rango S', () => {
    const r = calcularRango(100, 100, 0, 10);
    expect(r.combustibleAhorrado).toBeCloseTo(1);
    expect(r.escudoRestante).toBeCloseTo(1);
    expect(r.score).toBeCloseTo(1);
    expect(r.rango).toBe('S');
  });

  it('partida mediocre: umbrales B/C', () => {
    // 30% combustible, 30% escudo ⇒ score 0.3 ⇒ C
    const r = calcularRango(30, 100, 7, 10);
    expect(r.score).toBeCloseTo(0.3);
    expect(r.rango).toBe('C');
    // 40% combustible, 40% escudo ⇒ 0.4 ⇒ B (umbral 0.35)
    const r2 = calcularRango(40, 100, 6, 10);
    expect(r2.rango).toBe('B');
  });

  it('frontera exacta de umbrales', () => {
    // score 0.75 exacto: 0.6·(91.667%) + 0.4·(escudo 0.5) = 0.75
    const r = calcularRango(91.6666667, 100, 5, 10);
    expect(r.score).toBeCloseTo(0.75, 6);
    expect(r.rango).toBe('S');
    // justo por debajo de 0.55 ⇒ B (umbral A en 0.55)
    // 0.6·0.9 + 0.4·0.02 = 0.548
    expect(calcularRango(90, 100, 9.8, 10).rango).toBe('B');
  });

  it('combustible alto y escudo bajo se compensan', () => {
    // 100% combustible, 0% escudo ⇒ 0.6 ⇒ A
    const r = calcularRango(100, 100, 10, 10);
    expect(r.rango).toBe('A');
  });

  it('clamp: valores fuera de rango se acotan', () => {
    const r = calcularRango(150, 100, -5, 10);
    expect(r.score).toBe(1);
    const r2 = calcularRango(-10, 100, 20, 10);
    expect(r2.score).toBe(0);
  });

  it('pesos configurables desde JSON', () => {
    const pesos = { combustible: 1, escudo: 0 };
    // solo importa el combustible
    const r = calcularRango(50, 100, 10, 10, pesos);
    expect(r.score).toBeCloseTo(0.5, 12);
  });

  it('umbrales configurables', () => {
    const umbrales = { S: 0.4, A: 0.3, B: 0.2 };
    expect(calcularRango(50, 100, 0, 10, PESOS_POR_DEFECTO, umbrales).rango).toBe('S');
    expect(UMBRALES_POR_DEFECTO.S).toBe(0.75);
  });
});
