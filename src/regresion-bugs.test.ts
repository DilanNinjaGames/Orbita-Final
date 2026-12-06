/**
 * PRUEBAS DE REGRESIÓN de los 3 bugs corregidos.
 *
 * Bug 1: muerte instantánea por combustible (ya corregido).
 *   - Nivel 1: la ruta recta debe GANAR con margen.
 *   - Niveles 2 y 3: la ruta recta debe FALLAR (por diseño de dificultad).
 *     La prueba que verifica victoria en 2 y 3 vive en regresion-dificultad.test.ts
 *     usando las rutas de referencia.
 * Bug 3: radiación descalibrada (escudo roto lejos de la nebulosa).
 * Bug 2: audio (en audio.test.ts).
 */
import { describe, expect, it } from 'vitest';
import { construirCampo } from './domain/calculus/campo.js';
import { gradiente } from './domain/calculus/derivadas.js';
import { construirDensidad, radiacionRiemann } from './domain/calculus/triple.js';
import { crearEstado } from './application/estado.js';
import {
  avanzarRuta,
  costoPrevisto,
  iniciarRuta,
  modeloDeNivel,
  integrando,
  VEL_RUTA,
} from './application/ruta.js';
import { paso, ejecutar, DT } from './application/bucle.js';
import { listarNiveles } from './infrastructure/niveles.js';
import type { Punto } from './domain/calculus/tipos.js';
import type { Nivel } from './application/estado.js';

// ─── helpers ──────────────────────────────────────────────────────────────────

function encontrarPuntoLejos(nivel: Nivel): Punto {
  const candidatos: Punto[] = [
    { x: nivel.ancho / 2, y: nivel.alto / 2 },
    { x: nivel.inicio.x, y: nivel.inicio.y },
    { x: nivel.ancho * 0.8, y: nivel.alto * 0.1 },
    { x: nivel.ancho * 0.1, y: nivel.alto * 0.8 },
    { x: nivel.ancho * 0.9, y: nivel.alto * 0.9 },
    { x: nivel.ancho * 0.5, y: nivel.alto * 0.1 },
    { x: nivel.ancho * 0.5, y: nivel.alto * 0.9 },
  ];
  for (const p of candidatos) {
    const minDistSigma =
      nivel.nebulosas.length === 0
        ? Infinity
        : Math.min(...nivel.nebulosas.map((n) => Math.hypot(p.x - n.x, p.y - n.y) / n.sigma));
    if (minDistSigma >= 4) return p;
  }
  return candidatos[0];
}

function rutaRecta(a: Punto, b: Punto, pasoMuestreo = 15): Punto[] {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(2, Math.round(L / pasoMuestreo));
  return Array.from({ length: n + 1 }, (_, i) => ({
    x: a.x + (b.x - a.x) * (i / n),
    y: a.y + (b.y - a.y) * (i / n),
  }));
}

function simularRutaRecta(nivel: ReturnType<typeof listarNiveles>[number]) {
  const campo = construirCampo(nivel.fuentes);
  const pts = rutaRecta(nivel.inicio, nivel.salida);
  const estado = crearEstado(nivel, 0);
  estado.fase = 'vuelo';
  estado.ruta = iniciarRuta(pts, estado.nave.pos);
  let pasos = 0;
  while (estado.fase === 'vuelo' && pasos < 20000) {
    paso(estado);
    pasos++;
  }
  const costo = costoPrevisto(campo, pts, modeloDeNivel(nivel))!;
  return { estado, pasos, campo, costo };
}

// ─── Bug 1: modelo de costo acotado ───────────────────────────────────────────

describe('REGRESIÓN Bug 1 — nivel 1: ruta recta completable', () => {
  it('nivel1: la ruta recta GANA con combustible y escudo restantes', () => {
    const nivel = listarNiveles()[0];
    const { estado, costo } = simularRutaRecta(nivel);
    // Debe ganar.
    expect(estado.fase).toBe('resultado');
    expect(estado.resultado?.gano).toBe(true);
    // Con margen razonable.
    expect(estado.combustible).toBeGreaterThan(nivel.combustibleInicial * 0.2);
    expect(estado.radiacionAcumulada).toBeLessThan(nivel.radiacionMaxima * 0.7);
    // Costo < 60% del tanque (ruta alejada de masas).
    expect(costo.simpson).toBeLessThan(nivel.combustibleInicial * 0.60);
    // Vista previa ≈ consumo real (misma fórmula, tolerancia 5%).
    expect(
      Math.abs(estado.integralAcumulada - costo.simpson) / costo.simpson,
    ).toBeLessThan(0.05);
  });

  it('nivel1: sin derrota en el primer segundo (≥ 60 pasos)', () => {
    const nivel = listarNiveles()[0];
    const { pasos } = simularRutaRecta(nivel);
    expect(pasos).toBeGreaterThan(60);
  });
});

describe('REGRESIÓN Bug 1 — niveles 2 y 3: ruta recta falla (dificultad)', () => {
  /**
   * Después del rediseño de dificultad la ruta recta DEBE fallar en
   * nivel2 (roca) y nivel3 (agujero central). Estos tests verifican
   * que el fix de combustible (clamp de gradiente) NO eliminó el
   * obstáculo intencionado. Las rutas ganadoras están en
   * regresion-dificultad.test.ts.
   */
  it('nivel2: la ruta recta FALLA (roca o agujero en el camino)', () => {
    const nivel = listarNiveles()[1];
    const { estado } = simularRutaRecta(nivel);
    expect(estado.resultado?.gano).toBe(false);
  });

  it('nivel3: la ruta recta FALLA (agujero central en y=360)', () => {
    const nivel = listarNiveles()[2];
    const { estado } = simularRutaRecta(nivel);
    expect(estado.resultado?.gano).toBe(false);
  });
});

describe('REGRESIÓN Bug 1 — invariantes del modelo de costo', () => {
  it('costo acumulado en t=0 es 0', () => {
    const nivel = listarNiveles()[0];
    const estado = crearEstado(nivel, 0);
    expect(estado.integralAcumulada).toBe(0);
    expect(estado.combustible).toBe(nivel.combustibleInicial);
  });

  it('el gradiente acotado nunca supera maxGradiente en el integrando', () => {
    // Usamos el nivel3 que tiene el agujero más central y gradiente mayor.
    const nivel = listarNiveles()[2];
    const campo = construirCampo(nivel.fuentes);
    const modelo = modeloDeNivel(nivel);
    const f = nivel.fuentes.find((fu) => fu.tipo === 'agujero')!;
    // A 40 px del agujero: el gradiente real es enorme.
    const gReal = gradiente(campo, f.x + 40, f.y, 1).magnitud;
    expect(gReal).toBeGreaterThan(modelo.maxGradiente);
    // Pero el integrando acotado respeta el tope.
    expect(integrando(campo, f.x + 40, f.y, modelo)).toBeLessThanOrEqual(
      modelo.k + modelo.c * modelo.maxGradiente + 1e-12,
    );
  });

  it('vista previa y consumo real coinciden en nivel 1 (tolerancia 5%)', () => {
    const nivel = listarNiveles()[0];
    const { estado, costo } = simularRutaRecta(nivel);
    expect(
      Math.abs(estado.integralAcumulada - costo.simpson) / costo.simpson,
    ).toBeLessThan(0.05);
    expect(Math.abs(costo.trapecio - costo.simpson) / costo.simpson).toBeLessThan(0.02);
  });
});

// ─── Bug 3: radiación calibrada ───────────────────────────────────────────────

describe('REGRESIÓN Bug 3 — dosis calibrada', () => {
  for (const nivel of listarNiveles()) {
    it(`nivel ${nivel.id}: radiación monótona y ~0 lejos de todas las nebulosas`, () => {
      if (nivel.nebulosas.length === 0) return;
      const densidad = construirDensidad(nivel.nebulosas);
      const R = nivel.radioEscudo;
      const sigma = nivel.nebulosas[0].sigma;
      const medir = (d: number): number =>
        nivel.escalaDosis *
        radiacionRiemann(densidad, nivel.nebulosas[0].x + d, nivel.nebulosas[0].y, 0, R, {
          nr: 12,
          nTheta: 12,
          nPhi: 12,
        });
      const centro = medir(0);
      const s1 = medir(sigma);
      const s2 = medir(2 * sigma);
      const s4 = medir(4 * sigma);
      void s4;
      // Monótona decreciente.
      expect(centro).toBeGreaterThan(s1);
      expect(s1).toBeGreaterThan(s2);
      // Centro calibrado (1–2 u/s).
      expect(centro).toBeGreaterThan(1.0);
      expect(centro).toBeLessThan(2.0);
      // Lejos de TODAS las nebulosas: < 0.01 u/s.
      const puntoLejos = encontrarPuntoLejos(nivel);
      const radLejos =
        nivel.escalaDosis *
        radiacionRiemann(densidad, puntoLejos.x, puntoLejos.y, 0, R, {
          nr: 12,
          nTheta: 12,
          nPhi: 12,
        });
      expect(radLejos).toBeLessThan(0.01);
      expect(radLejos).toBeLessThan(centro * 0.01);
    });
  }

  it('la dosis no depende del framerate (30 vs 60 FPS simulados)', () => {
    const nivel = listarNiveles().find((n) => n.nebulosas.length > 0)!;
    const correr = (fps: number) => {
      const estado = crearEstado(nivel, 0);
      estado.fase = 'vuelo';
      estado.nave.pos = { x: nivel.nebulosas[0].x + 100, y: nivel.nebulosas[0].y };
      const ac = { restante: 0 };
      let pasos = 0;
      for (let i = 0; i < fps * 2; i++) pasos += ejecutar(estado, 1 / fps, ac);
      return { dosis: estado.radiacionAcumulada, pasos };
    };
    const r60 = correr(60);
    const r30 = correr(30);
    expect(Math.abs(r60.dosis - r30.dosis)).toBeLessThan(r60.dosis * 0.01 + 1e-12);
    expect(r60.dosis).toBeGreaterThan(0);
  });
});

// ─── Velocidad constante por longitud de arco ─────────────────────────────────

describe('avanzarRuta — velocidad constante', () => {
  it('la nave avanza VEL_RUTA·dt por paso en línea recta', () => {
    const nivel = listarNiveles()[0];
    const campo = construirCampo(nivel.fuentes);
    const estado = crearEstado(nivel, 0);
    estado.fase = 'vuelo';
    const ruta = iniciarRuta(
      [{ x: 120, y: 360 }, { x: 1120, y: 360 }],
      estado.nave.pos,
    )!;
    const antes = estado.nave.pos.x;
    const { nave } = avanzarRuta(campo, ruta, estado.nave, DT, modeloDeNivel(nivel));
    expect(nave.pos.x - antes).toBeCloseTo(VEL_RUTA * DT, 6);
  });
});
