/**
 * Bucle de juego con PASO DE TIEMPO FIJO.
 *
 * El paso de física se ejecuta con dt fijo (1/60 s) mediante un
 * ACUMULADOR: cada frame de render aporta el tiempo real transcurrido
 * al acumulador y se ejecutan tantos pasos fijos como quepan. Así la
 * física es determinista e independiente del framerate (clave para
 * que las pruebas y la defensa sean reproducibles).
 */
import { construirCampo } from '../domain/calculus/campo.js';
import { construirDensidad, radiacionMonteCarlo, radiacionRiemann } from '../domain/calculus/triple.js';
import { pasoNave } from './fisica.js';
import { avanzarRuta } from './ruta.js';
import { evaluarReglas } from './reglas.js';
import type { EstadoJuego } from './estado.js';

export const DT = 1 / 60; // paso fijo

/**
 * Radio de la ZONA INESTABLE alrededor de cada agujero negro: allí
 * la función 1/(d²) asociada a la singularidad DIVERGE y la
 * turbulencia del campo daña el escudo mientras la nave permanece.
 */
export const RADIO_ZONA_INESTABLE = (nivelRadioAgujero: number): number => nivelRadioAgujero * 3;

/** Daño de radiación por segundo dentro de la zona inestable. */
export const DANIO_ZONA_INESTABLE = 0.8;

/**
 * Ejecuta UN paso fijo de simulación (muta el estado, que es propiedad
 * del bucle; la presentación solo lo lee).
 */
export function paso(estado: EstadoJuego): void {
  if (estado.fase !== 'jugando') return;
  const nivel = estado.nivel;

  const campo = construirCampo(nivel.fuentes);
  const densidad = construirDensidad(nivel.nebulosas);

  // 1. Movimiento: empuje del teclado o seguimiento de la ruta.
  let nave = estado.nave;
  if (estado.ruta) {
    const { nave: naveRuta, ruta, combustibleGastado } = avanzarRuta(campo, estado.ruta, nave, DT);
    nave = naveRuta;
    estado.ruta = ruta;
    estado.combustible -= combustibleGastado;
    estado.empuje = { x: 0, y: 0 };
  } else {
    nave = pasoNave(campo, nave, estado.empuje, DT);
  }
  estado.nave = nave;

  // 2. Radiación: integral triple del escudo + acumulación temporal.
  //    Riemann esférico para el valor "oficial"; Monte Carlo para el
  //    panel de explicación se calcula en presentation (no cada paso).
  const rad = radiacionRiemann(densidad, nave.pos.x, nave.pos.y, 0, nivel.radioEscudo, {
    nr: 8,
    nTheta: 12,
    nPhi: 12,
  });
  estado.radiacionInstantanea = rad;
  // dRadiación = ∭ρ dV · dt (integración temporal rectangular).
  estado.radiacionAcumulada += rad * DT;

  // 3. Combustible: gasto base por tiempo en vuelo manual (la ruta
  //    gasta su integral de línea en avanzarRuta).
  if (!estado.ruta) estado.combustible -= 0.6 * DT;

  // 3b. ZONA INESTABLE: dentro del radio de exclusión de una
  //     singularidad (1/(d²) diverge) el escudo sufre daño.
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

  // 4. Portales: teletransporte si la nave cruza con velocidad adecuada.
  for (const portal of nivel.portales) {
    const d = Math.hypot(nave.pos.x - portal.x, nave.pos.y - portal.y);
    const v = Math.hypot(nave.vel.x, nave.vel.y);
    if (d < 30 && v >= portal.velocidadMin && v <= portal.velocidadMax) {
      nave.pos.x = portal.gemeloX;
      nave.pos.y = portal.gemeloY;
      break;
    }
  }

  // 5. Reglas de victoria/derrota.
  evaluarReglas(estado);
}

/**
 * Bucle con acumulador: dado el tiempo real transcurrido desde la
 * última llamada, ejecuta pasos fijos. Devuelve los pasos ejecutados
 * (útil para pruebas).
 */
export function ejecutar(estado: EstadoJuego, tiempoReal: number, acumulador: { restante: number }): number {
  acumulador.restante += tiempoReal;
  let pasos = 0;
  while (acumulador.restante >= DT) {
    paso(estado);
    acumulador.restante -= DT;
    pasos++;
    if (estado.fase !== 'jugando') break;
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
