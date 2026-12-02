/**
 * Tipos y estado del juego (capa application).
 * Aquí NO hay DOM: el estado es un objeto plano que la capa de
 * presentación lee y la capa de application muta con `paso()`.
 */
import type { Fuente, Nebulosa, Punto } from '../domain/calculus/tipos.js';

/** Definición de un nivel (la llena infrastructure a partir del JSON). */
export interface Nivel {
  id: string;
  nombre: string;
  ancho: number;
  alto: number;
  /** Posición inicial de la nave. */
  inicio: Punto;
  /** Zona de victoria: círculo de salida. */
  salida: { x: number; y: number; radio: number };
  fuentes: Fuente[];
  nebulosas: Nebulosa[];
  /** Portales: discontinuidad evitable + punto gemelo. */
  portales: {
    x: number;
    y: number;
    gemeloX: number;
    gemeloY: number;
    velocidadMin: number;
    velocidadMax: number;
  }[];
  /** Radio del horizonte de cada agujero negro (derrota al entrar). */
  radioAgujero: number;
  combustibleInicial: number;
  /** Máxima radiación acumulada soportada. */
  radiacionMaxima: number;
  radioEscudo: number;
}

/** Fases de la partida. */
export type Fase = 'jugando' | 'ganado' | 'perdido';

export interface EstadoNave {
  pos: Punto;
  vel: Punto; // velocidad (px/s)
}

/** Ruta dibujada por el jugador, en ejecución o pendiente. */
export interface RutaActiva {
  /** Puntos uniformemente espaciados de la curva parametrizada. */
  puntos: Punto[];
  /** Índice del siguiente punto objetivo. */
  objetivo: number;
  /** Velocidad de seguimiento (px/s). */
  velocidad: number;
}

export interface EstadoJuego {
  nivel: Nivel;
  nave: EstadoNave;
  /** Empuje actual del jugador: componentes en [−1, 1]. */
  empuje: Punto;
  combustible: number;
  /** Radiación instantánea del escudo (unidades/seg). */
  radiacionInstantanea: number;
  /** Radiación total absorbida. */
  radiacionAcumulada: number;
  ruta: RutaActiva | null;
  fase: Fase;
  motivo: string | null;
  /** Puntos crudos dibujados por el mouse (para vista previa). */
  rutaDibujada: Punto[] | null;
  /** True mientras la nave está en el radio de exclusión de una
   *  singularidad (1/(d²) diverge ahí): la turbulencia daña el escudo. */
  enZonaInestable: boolean;
}

/** Fábrica del estado inicial de un nivel. */
export function crearEstado(nivel: Nivel): EstadoJuego {
  return {
    nivel,
    nave: { pos: { ...nivel.inicio }, vel: { x: 0, y: 0 } },
    empuje: { x: 0, y: 0 },
    combustible: nivel.combustibleInicial,
    radiacionInstantanea: 0,
    radiacionAcumulada: 0,
    ruta: null,
    fase: 'jugando',
    motivo: null,
    rutaDibujada: null,
    enZonaInestable: false,
  };
}
