import { describe, expect, it } from 'vitest';
import { simula, transicion, type FaseJuego, type Accion } from './fases.js';

describe('máquina de estados: transiciones legales', () => {
  const casos: [FaseJuego, Accion, FaseJuego][] = [
    ['menu', 'JUGAR', 'briefing'],
    ['menu', 'ABRIR_COMO_JUGAR', 'comoJugar'],
    ['menu', 'ENTRAR_LAB', 'laboratorio'],
    ['comoJugar', 'CERRAR_COMO_JUGAR', 'menu'],
    ['briefing', 'EMPEZAR', 'planificacion'],
    ['planificacion', 'LANZAR', 'vuelo'],
    ['vuelo', 'TERMINAR', 'resultado'],
    ['resultado', 'REINTENTAR', 'planificacion'],
    ['resultado', 'AL_MENU', 'menu'],
    ['laboratorio', 'SALIR_LAB', 'menu'],
  ];
  it.each(casos)('%s + %s → %s', (desde, accion, esperada) => {
    expect(transicion(desde, accion)).toBe(esperada);
  });
});

describe('máquina de estados: acciones ilegales no tienen efecto', () => {
  const ilegales: [FaseJuego, Accion][] = [
    ['menu', 'LANZAR'], // nunca puede empezar una partida sola
    ['menu', 'EMPEZAR'],
    ['briefing', 'LANZAR'], // sin pasar por planificación
    ['briefing', 'TERMINAR'],
    ['planificacion', 'TERMINAR'],
    ['planificacion', 'JUGAR'],
    ['resultado', 'LANZAR'],
    ['comoJugar', 'LANZAR'],
    ['laboratorio', 'LANZAR'],
    ['vuelo', 'JUGAR'],
    ['vuelo', 'EMPEZAR'],
  ];
  it.each(ilegales)('%s + %s → sin cambio', (desde, accion) => {
    expect(transicion(desde, accion)).toBe(desde);
  });
});

describe('simula (qué fases integran física)', () => {
  it('solo vuelo y laboratorio sin pausa', () => {
    expect(simula('vuelo', false)).toBe(true);
    expect(simula('laboratorio', false)).toBe(true);
    expect(simula('vuelo', true)).toBe(false); // pausa congela
    expect(simula('laboratorio', true)).toBe(false);
    expect(simula('planificacion', false)).toBe(false);
    expect(simula('briefing', false)).toBe(false);
    expect(simula('menu', false)).toBe(false);
    expect(simula('resultado', false)).toBe(false);
  });
});
