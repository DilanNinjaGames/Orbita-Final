/**
 * Bucle de juego con PASO DE TIEMPO FIJO.
 *
 * v2: la simulación SOLO corre en VUELO (sin pausa) o LABORATORIO.
 * En PLANIFICACIÓN/BRIEFING el paso no integra nada: la nave está
 * quieta en A y no se gasta combustible ni radiación. VUELO solo se
 * alcanza con la acción LANZAR de la máquina de estados.
 */
import { construirCampo } from '../domain/calculus/campo.js';
import { construirDensidad, radiacionMonteCarlo, radiacionRiemann } from '../domain/calculus/triple.js';
import { simula, transicion } from './fases.js';
import { pasoNave } from './fisica.js';
import { avanzarRuta, modeloDeNivel } from './ruta.js';
import { evaluarReglas, construirResultado } from './reglas.js';
import type { EstadoJuego } from './estado.js';

export const DT = 1 / 60; // paso fijo

/** Radio de la ZONA INESTABLE: allí 1/(d²) diverge y el escudo sufre. */
export const RADIO_ZONA_INESTABLE = (nivelRadioAgujero: number): number => nivelRadioAgujero * 3;

/** Daño de radiación por segundo dentro de la zona inestable. */
export const DANIO_ZONA_INESTABLE = 0.8;

/**
 * Ejecuta UN paso fijo de simulación. Fuera de VUELO/LABORATORIO no
 * tiene efecto físico.
 */
export function paso(estado: EstadoJuego): void {
  if (!simula(estado.fase, estado.pausado)) return;
  const nivel = estado.nivel;

  const campo = construirCampo(nivel.fuentes);
  const densidad = construirDensidad(nivel.nebulosas);

  // 1. Movimiento: empuje del teclado o seguimiento de la ruta.
  //    En ruta: velocidad CONSTANTE por longitud de arco; el campo
  //    gravitacional NO mueve la nave, solo encarece el combustible.
  let nave = estado.nave;
  const modelo = modeloDeNivel(nivel);
  if (estado.fase === 'vuelo' && estado.ruta) {
    const { nave: naveRuta, ruta, combustibleGastado } = avanzarRuta(campo, estado.ruta, nave, DT, modelo);
    nave = naveRuta;
    const rutaTerminoAhora = ruta === null; // la ruta acaba de completarse
    estado.ruta = ruta;
    estado.combustible -= combustibleGastado;
    estado.integralAcumulada += combustibleGastado;
    estado.empuje = { x: 0, y: 0 };
    estado.nave = nave;

    // Cuando la ruta termina, evaluar victoria inmediatamente antes de
    // que el siguiente frame entre en vuelo manual y descuente combustible.
    if (rutaTerminoAhora) {
      const veredicto = evaluarReglas(estado);
      if (veredicto.gano !== null) {
        estado.resultado = construirResultado(estado, veredicto.gano, veredicto.motivo);
        estado.fase = transicion(estado.fase, 'TERMINAR');
        return;
      }
    }
  } else {
    nave = pasoNave(campo, nave, estado.empuje, DT);
    // Vuelo manual: gasto base por segundo (la ruta gasta su integral).
    estado.combustible -= 0.6 * DT;
  }
  estado.nave = nave;

  // 2. Radiación: integral triple del escudo ESCALADA a unidades de
  //    escudo (fix Bug 3: ρ0·V estaba 3 órdenes por encima del máximo).
  //    Dosis/s = escalaDosis · ∭ρdV; acumulación con DT fijo
  //    (independiente de los FPS).
  const radBruta = radiacionRiemann(densidad, nave.pos.x, nave.pos.y, 0, nivel.radioEscudo, {
    nr: 8,
    nTheta: 12,
    nPhi: 12,
  });
  estado.radiacionInstantanea = nivel.escalaDosis * radBruta;
  estado.radiacionAcumulada += estado.radiacionInstantanea * DT;

  // 3. ZONA INESTABLE: daño dentro del radio de exclusión.
  const radioInestable = RADIO_ZONA_INESTABLE(nivel.radioAgujero);
  estado.enZonaInestable = false;
  for (const fuente of nivel.fuentes) {
    if (fuente.tipo !== 'agujero') continue;
    const d = Math.hypot(nave.pos.x - fuente.x, nave.pos.y - fuente.y);
    if (d < radioInestable) {
      estado.enZonaInestable = true;
      estado.radiacionAcumulada += DANIO_ZONA_INESTABLE * DT;
      break;
    }
  }

  // 4. Portales (solo en vuelo): teletransporte con velocidad adecuada.
  if (estado.fase === 'vuelo') {
    for (const portal of nivel.portales) {
      const d = Math.hypot(nave.pos.x - portal.x, nave.pos.y - portal.y);
      const v = Math.hypot(nave.vel.x, nave.vel.y);
      if (d < 30 && v >= portal.velocidadMin && v <= portal.velocidadMax) {
        nave.pos.x = portal.gemeloX;
        nave.pos.y = portal.gemeloY;
        break;
      }
    }
  }

  // 5. Incrementar tiempoVuelo (solo en VUELO, para posición de rocas orbitales).
  if (estado.fase === 'vuelo') {
    estado.tiempoVuelo += DT;
  }

  // 6. Reglas: solo el nivel (no el laboratorio) tiene derrota.
  if (estado.fase === 'vuelo') {
    const veredicto = evaluarReglas(estado);
    if (veredicto.gano !== null) {
      estado.resultado = construirResultado(estado, veredicto.gano, veredicto.motivo);
      estado.fase = transicion(estado.fase, 'TERMINAR');
    }
  }
}

/** 
 * Bucle con acumulador: dado el tiempo real transcurrido, ejecuta
 * pasos fijos. Devuelve los pasos ejecutados.
 */
export function ejecutar(estado: EstadoJuego, tiempoReal: number, acumulador: { restante: number }): number {
  if (!simula(estado.fase, estado.pausado)) return 0;
  acumulador.restante += tiempoReal;
  let pasos = 0;
  while (acumulador.restante >= DT) {
    paso(estado);
    acumulador.restante -= DT;
    pasos++;
    if (!simula(estado.fase, estado.pausado)) break;
  }
  return pasos;
}

/** Valor Monte Carlo de la radiación (para el panel explicación). */
export function radiacionMonteCarloDe(estado: EstadoJuego): number {
  const densidad = construirDensidad(estado.nivel.nebulosas);
  return radiacionMonteCarlo(
    densidad,
    estado.nave.pos.x,
    estado.nave.pos.y,
    0,
    estado.nivel.radioEscudo,
    { muestras: 2000, semilla: 2026 },
  );
}
