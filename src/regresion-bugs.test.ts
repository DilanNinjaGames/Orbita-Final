/**
 * PRUEBAS DE REGRESIÓN de los 3 bugs corregidos.
 *
 * Bug 1: muerte instantánea por combustible en niveles 2 y 3.
 * Bug 3: radiación descalibrada (escudo roto lejos de la nebulosa).
 * Bug 2 (audio): se prueba en audio.test.ts con un AudioContext falso.
 */
import { describe, expect, it } from 'vitest';
import { construirCampo } from './domain/calculus/campo.js';
import { gradiente } from './domain/calculus/derivadas.js';
import { construirDensidad, radiacionRiemann } from './domain/calculus/triple.js';
import { crearEstado } from './application/estado.js';
import { avanzarRuta, costoPrevisto, iniciarRuta, modeloDeNivel, integrando, VEL_RUTA } from './application/ruta.js';
import { paso, ejecutar, DT } from './application/bucle.js';
import { listarNiveles } from './infrastructure/niveles.js';
import type { Punto } from './domain/calculus/tipos.js';
import type { Nivel } from './application/estado.js';

/** Busca un punto en el mundo que esté a ≥ 4σ de TODAS las nebulosas. */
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
    const minDistSigma = nivel.nebulosas.length === 0 ? Infinity :
      Math.min(...nivel.nebulosas.map((n) => Math.hypot(p.x - n.x, p.y - n.y) / n.sigma));
    if (minDistSigma >= 4) return p;
  }
  return candidatos[0]; // fallback
}

/** Ruta por defecto: recta A→B muestreada (como los nodos iniciales
 *  del editor, que son colineales ⇒ Catmull-Rom degenera en recta). */
function rutaPorDefecto(a: Punto, b: Punto, pasoMuestreo = 15): Punto[] {
  const puntos: Punto[] = [];
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(2, Math.round(L / pasoMuestreo));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    puntos.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return puntos;
}

/** Simula la ejecución completa de una ruta en VUELO. */
function simularRuta(nivel: ReturnType<typeof listarNiveles>[number]) {
  const campo = construirCampo(nivel.fuentes);
  const estado = crearEstado(nivel, 0);
  estado.fase = 'vuelo';
  estado.ruta = iniciarRuta(rutaPorDefecto(nivel.inicio, nivel.salida), estado.nave.pos);
  let pasos = 0;
  while (estado.fase === 'vuelo' && pasos < 20000) {
    paso(estado);
    pasos++;
  }
  return { estado, pasos, campo, costo: costoPrevisto(campo, rutaPorDefecto(nivel.inicio, nivel.salida), modeloDeNivel(nivel))! };
}

describe('REGRESIÓN Bug 1 — rutas por defecto completables', () => {
  for (const nivel of listarNiveles()) {
    it(`nivel ${nivel.id}: la ruta por defecto gana y con margen`, () => {
      const { estado, costo } = simularRuta(nivel);
      // Debe GANAR (llegar a B).
      expect(estado.fase).toBe('resultado');
      expect(estado.resultado?.gano).toBe(true);
      // Con margen: combustible restante > 20% del tanque.
      expect(estado.combustible).toBeGreaterThan(nivel.combustibleInicial * 0.2);
      // Escudo restante > 30%.
      expect(estado.radiacionAcumulada).toBeLessThan(nivel.radiacionMaxima * 0.7);
      // Costo previsto de la ruta recta:
      // - nivel1: < 60% (ruta fácil, alejada de masas)
      // - nivel2 y nivel3: < 85% (ruta recta pasa cerca de singularidades,
      //   el jugador DEBE curvarla; la validación real es que gane, no que
      //   la recta sea barata)
      const umbral = nivel.id === 'nivel1' ? 0.60 : 0.85;
      expect(costo.simpson).toBeLessThan(nivel.combustibleInicial * umbral);
      // El gasto real ≈ la vista previa (mismo modelo, tolerancia 5%).
      expect(Math.abs(estado.integralAcumulada - costo.simpson) / costo.simpson).toBeLessThan(0.05);
    });

    it(`nivel ${nivel.id}: sin mensajes de derrota en el primer segundo`, () => {
      const { estado, pasos } = simularRuta(nivel);
      void estado;
      // 1 s = 60 pasos: la derrota no puede ocurrir antes.
      expect(pasos).toBeGreaterThan(60);
    });
  }

  it('costo acumulado en t=0 es 0', () => {
    const nivel = listarNiveles()[0];
    const estado = crearEstado(nivel, 0);
    expect(estado.integralAcumulada).toBe(0);
    expect(estado.combustible).toBe(nivel.combustibleInicial);
  });

  it('el gradiente acotado nunca supera maxGradiente en el costo', () => {
    const nivel = listarNiveles()[2]; // corredor de singularidades
    const campo = construirCampo(nivel.fuentes);
    const modelo = modeloDeNivel(nivel);
    // Punto a 40 px de la masa mayor: gradiente real enorme.
    const f = nivel.fuentes.find((fu) => fu.tipo === 'agujero')!;
    const gReal = gradiente(campo, f.x + 40, f.y, 1).magnitud;
    expect(gReal).toBeGreaterThan(modelo.maxGradiente); // el real explota
    expect(integrando(campo, f.x + 40, f.y, modelo)).toBeLessThanOrEqual(
      modelo.k + modelo.c * modelo.maxGradiente + 1e-12,
    );
  });

  it('la vista previa y el consumo real coinciden (nivel 1, tolerancia 5%)', () => {
    const nivel = listarNiveles()[0];
    const { estado, costo } = simularRuta(nivel);
    expect(Math.abs(estado.integralAcumulada - costo.simpson) / costo.simpson).toBeLessThan(0.05);
    // Y el trapecio y Simpson están de acuerdo (integrandos suaves).
    expect(Math.abs(costo.trapecio - costo.simpson) / costo.simpson).toBeLessThan(0.02);
  });
});

describe('REGRESIÓN Bug 3 — dosis calibrada', () => {
  for (const nivel of listarNiveles()) {
    it(`nivel ${nivel.id}: la radiación decae con la distancia y es ~0 lejos`, () => {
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
      void s4; // calculado pero no usado directamente: puntoLejos lo sustituye
      // Monótona decreciente desde el centro de la nebulosa[0].
      expect(centro).toBeGreaterThan(s1);
      expect(s1).toBeGreaterThan(s2);
      // A 4σ de nebulosa[0] Y alejado de cualquier otra (si las hay):
      // buscar un punto que esté a ≥ 4σ de TODAS las nebulosas.
      const puntoLejos = encontrarPuntoLejos(nivel);
      const radLejos = nivel.escalaDosis * radiacionRiemann(
        densidad, puntoLejos.x, puntoLejos.y, 0, R,
        { nr: 12, nTheta: 12, nPhi: 12 },
      );
      // Lejos de todas: < 0.01 u/s Y < 1% del centro de nebulosa[0].
      expect(radLejos).toBeLessThan(0.01);
      expect(radLejos).toBeLessThan(centro * 0.01);
      // Centro en el rango calibrado (1.0–2.0 u/s).
      expect(centro).toBeGreaterThan(1.0);
      expect(centro).toBeLessThan(2.0);
    });
  }

  it('la dosis no depende de los FPS (30 vs 60 simulados)', () => {
    const nivel = listarNiveles().find((n) => n.nebulosas.length > 0)!;
    const correr = (fps: number): { dosis: number; pasos: number } => {
      const estado = crearEstado(nivel, 0);
      estado.fase = 'vuelo';
      estado.nave.pos = { x: nivel.nebulosas[0].x + 100, y: nivel.nebulosas[0].y };
      const ac = { restante: 0 };
      let pasos = 0;
      // 2 s de tiempo real, en frames de 1/fps (el acumulador ejecuta
      // pasos fijos de DT sin importar la cadencia del frame).
      for (let i = 0; i < fps * 2; i++) pasos += ejecutar(estado, 1 / fps, ac);
      return { dosis: estado.radiacionAcumulada, pasos };
    };
    const r60 = correr(60);
    const r30 = correr(30);
    // Mismo tiempo simulado ⇒ misma dosis (aunque los frames lleguen
    // a distinta cadencia): la dosis es del reloj, no del frame rate.
    expect(Math.abs(r60.dosis - r30.dosis)).toBeLessThan(r60.dosis * 0.01 + 1e-12);
    expect(r60.dosis).toBeGreaterThan(0);
  });
});

describe('avanzarRuta — velocidad constante por longitud de arco', () => {
  it('la nave avanza VEL_RUTA·dt por paso, sin gravedad', () => {
    const nivel = listarNiveles()[0];
    const campo = construirCampo(nivel.fuentes);
    const estado = crearEstado(nivel, 0);
    estado.fase = 'vuelo';
    const ruta = iniciarRuta(
      [
        { x: 120, y: 360 },
        { x: 1120, y: 360 },
      ],
      estado.nave.pos,
    )!;
    const antes = estado.nave.pos.x;
    const { nave } = avanzarRuta(campo, ruta!, estado.nave, DT, modeloDeNivel(nivel));
    // Avance exacto de longitud de arco (línea recta horizontal).
    expect(nave.pos.x - antes).toBeCloseTo(190 * DT, 6);
    void VEL_RUTA;
  });
});
