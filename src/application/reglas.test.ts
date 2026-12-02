import { describe, expect, it } from 'vitest';
import { crearEstado, type EstadoJuego, type Nivel } from './estado.js';
import { evaluarReglas } from './reglas.js';
import { ejecutar, paso } from './bucle.js';

const nivel: Nivel = {
  id: 'test',
  nombre: 'test',
  ancho: 1000,
  alto: 640,
  inicio: { x: 100, y: 320 },
  salida: { x: 900, y: 320, radio: 40 },
  fuentes: [{ x: 500, y: 320, masa: 800, tipo: 'agujero' }],
  nebulosas: [],
  portales: [],
  radioAgujero: 25,
  combustibleInicial: 100,
  radiacionMaxima: 50,
  radioEscudo: 30,
};

describe('evaluarReglas', () => {
  it('victoria al entrar al círculo de salida', () => {
    const e = crearEstado(nivel);
    e.nave.pos = { x: 900, y: 320 };
    evaluarReglas(e);
    expect(e.fase).toBe('ganado');
  });

  it('derrota por combustible agotado', () => {
    const e = crearEstado(nivel);
    e.combustible = -1;
    evaluarReglas(e);
    expect(e.fase).toBe('perdido');
    expect(e.motivo).toContain('combustible');
  });

  it('derrota por radiación acumulada', () => {
    const e = crearEstado(nivel);
    e.radiacionAcumulada = nivel.radiacionMaxima + 1;
    evaluarReglas(e);
    expect(e.fase).toBe('perdido');
    expect(e.motivo).toContain('radiación');
  });

  it('derrota al caer al horizonte del agujero negro', () => {
    const e = crearEstado(nivel);
    e.nave.pos = { x: 500, y: 320 };
    evaluarReglas(e);
    expect(e.fase).toBe('perdido');
    expect(e.motivo).toContain('agujero');
  });

  it('fuera de peligro: sigue jugando', () => {
    const e = crearEstado(nivel);
    evaluarReglas(e);
    expect(e.fase).toBe('jugando');
  });
});

describe('bucle con paso fijo', () => {
  it('el acumulador ejecuta pasos fijos y el estado avanza', () => {
    const e = crearEstado(nivel);
    const ac = { restante: 0 };
    // 10 frames de 1/60 s ⇒ 10 pasos exactos.
    for (let i = 0; i < 10; i++) ejecutar(e, 1 / 60, ac);
    expect(ac.restante).toBeCloseTo(0, 12);
    // La nave se movió del inicio (el campo la atrae, pero se movió).
    const d = Math.hypot(e.nave.pos.x - nivel.inicio.x, e.nave.pos.y - nivel.inicio.y);
    expect(d).toBeGreaterThan(0);
    expect(e.combustible).toBeLessThan(nivel.combustibleInicial);
  });

  it('paso no hace nada si la partida terminó', () => {
    const e: EstadoJuego = crearEstado(nivel);
    e.fase = 'ganado';
    const antes = e.combustible;
    paso(e);
    expect(e.combustible).toBe(antes);
  });

  it('caída al agujero tras varios pasos (integración −∇f)', () => {
    const e = crearEstado(nivel);
    e.combustible = 1000; // para no perder por combustible
    e.nave.pos = { x: 500, y: 330 }; // rozando el horizonte
    for (let i = 0; i < 600 && e.fase === 'jugando'; i++) paso(e);
    expect(e.fase).toBe('perdido');
  });
});

describe('zona inestable (1/(d²) diverge)', () => {
  it('dentro del radio de exclusión marca el estado y acumula daño', () => {
    const e = crearEstado(nivel);
    // radioAgujero = 25 ⇒ zona inestable = 75. A 60 px del centro.
    e.nave.pos = { x: 500 + 60, y: 320 };
    e.combustible = 100; // para no perder por combustible en 1 paso
    paso(e);
    expect(e.enZonaInestable).toBe(true);
    expect(e.radiacionAcumulada).toBeGreaterThan(0);
  });

  it('fuera del radio de exclusión no hay daño por turbulencia', () => {
    const e = crearEstado(nivel);
    e.nave.pos = { x: 500 + 200, y: 320 }; // 200 > 75
    e.combustible = 100;
    paso(e);
    expect(e.enZonaInestable).toBe(false);
    // sin nebulosas ⇒ la única radiación sería la turbulencia: 0.
    expect(e.radiacionAcumulada).toBeCloseTo(0, 12);
  });
});
