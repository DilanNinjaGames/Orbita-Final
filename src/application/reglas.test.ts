import { describe, expect, it } from 'vitest';
import { crearEstado, type Nivel } from './estado.js';
import { evaluarReglas } from './reglas.js';
import { ejecutar, paso, DT } from './bucle.js';
import { transicion } from './fases.js';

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
  objetivoFrase: 'Llega al Portal B',
  concepto: 'Gradiente',
  notas: '',
  pesosRango: { combustible: 0.6, escudo: 0.4 },
  umbralesRango: { S: 0.75, A: 0.55, B: 0.35 },
  costo: { k: 0.02, c: 0.3, maxGradiente: 0.2 },
  escalaDosis: 8e-4,
  rocas: [],
  maxNodosControl: 6,
};

describe('evaluarReglas', () => {
  it('victoria al entrar al círculo de salida', () => {
    const e = crearEstado(nivel, 0);
    e.fase = 'vuelo';
    e.nave.pos = { x: 900, y: 320 };
    expect(evaluarReglas(e).gano).toBe(true);
  });

  it('derrota por combustible agotado', () => {
    const e = crearEstado(nivel, 0);
    e.combustible = -1;
    expect(evaluarReglas(e).gano).toBe(false);
    expect(evaluarReglas(e).motivo).toContain('combustible');
  });

  it('derrota por radiación acumulada', () => {
    const e = crearEstado(nivel, 0);
    e.radiacionAcumulada = nivel.radiacionMaxima + 1;
    const v = evaluarReglas(e);
    expect(v.gano).toBe(false);
    expect(v.motivo).toContain('radiación');
  });

  it('derrota al caer al horizonte del agujero negro', () => {
    const e = crearEstado(nivel, 0);
    e.nave.pos = { x: 500, y: 320 };
    const v = evaluarReglas(e);
    expect(v.gano).toBe(false);
    expect(v.motivo).toContain('agujero');
  });

  it('fuera de peligro: la partida sigue', () => {
    const e = crearEstado(nivel, 0);
    expect(evaluarReglas(e).gano).toBeNull();
  });
});

describe('bucle: congelamiento por fase', () => {
  it('en PLANIFICACIÓN no se mueve ni se gasta nada', () => {
    const e = crearEstado(nivel, 0); // fase inicial: planificacion
    const ac = { restante: 0 };
    for (let i = 0; i < 30; i++) ejecutar(e, 1 / 60, ac);
    expect(e.nave.pos.x).toBe(nivel.inicio.x);
    expect(e.nave.pos.y).toBe(nivel.inicio.y);
    expect(e.combustible).toBe(nivel.combustibleInicial);
    expect(e.radiacionAcumulada).toBe(0);
  });

  it('en VUELO pausado tampoco avanza', () => {
    const e = crearEstado(nivel, 0);
    e.fase = 'vuelo';
    e.pausado = true;
    const ac = { restante: 0 };
    for (let i = 0; i < 30; i++) ejecutar(e, 1 / 60, ac);
    expect(e.nave.pos.x).toBe(nivel.inicio.x);
    expect(e.combustible).toBe(nivel.combustibleInicial);
  });

  it('en VUELO la simulación corre y gasta combustible', () => {
    const e = crearEstado(nivel, 0);
    e.fase = 'vuelo';
    const ac = { restante: 0 };
    for (let i = 0; i < 10; i++) ejecutar(e, 1 / 60, ac);
    expect(e.combustible).toBeLessThan(nivel.combustibleInicial);
    expect(e.nave.pos.x).not.toBe(nivel.inicio.x);
  });

  it('la derrota en vuelo produce resultado y fase resultado', () => {
    const e = crearEstado(nivel, 0);
    e.fase = 'vuelo';
    e.combustible = 1000; // para no perder por combustible
    e.nave.pos = { x: 500, y: 330 };
    for (let i = 0; i < 600 && e.fase === 'vuelo'; i++) paso(e);
    expect(e.fase).toBe('resultado');
    expect(e.resultado?.gano).toBe(false);
    expect(e.resultado?.rango).toBeDefined();
  });

  it('zona inestable: marca y daña', () => {
    const e = crearEstado(nivel, 0);
    e.fase = 'vuelo';
    e.nave.pos = { x: 500 + 60, y: 320 };
    e.combustible = 100;
    paso(e);
    expect(e.enZonaInestable).toBe(true);
    expect(e.radiacionAcumulada).toBeGreaterThan(0);
  });

  it('fuera de la zona inestable no hay daño por turbulencia', () => {
    const e = crearEstado(nivel, 0);
    e.fase = 'vuelo';
    e.nave.pos = { x: 500 + 200, y: 320 };
    e.combustible = 100;
    paso(e);
    expect(e.enZonaInestable).toBe(false);
    expect(e.radiacionAcumulada).toBeCloseTo(0, 12);
  });

  it('DT es el paso fijo 1/60', () => {
    expect(DT).toBeCloseTo(1 / 60, 12);
  });

  it('transición LANZAR lleva a vuelo (flujo jugador)', () => {
    const e = crearEstado(nivel, 0);
    e.fase = transicion(e.fase, 'LANZAR');
    expect(e.fase).toBe('vuelo');
  });
});
