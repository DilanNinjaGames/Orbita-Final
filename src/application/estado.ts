/**
 * Tipos y estado del juego (capa application).
 * Aquí NO hay DOM: el estado es un objeto plano que la capa de
 * presentación lee y la capa de application muta con `paso()`.
 */
import type { Fuente, Nebulosa, Punto } from '../domain/calculus/tipos.js';
import type { FaseJuego } from './fases.js';
import type { PesosRango, UmbralesRango, ResultadoRango } from './rango.js';

/** Definición de un nivel (la llena infrastructure a partir del JSON). */
export interface Nivel {
  id: string;
  nombre: string;
  ancho: number;
  alto: number;
  /** Posición inicial de la nave (A · ESTACIÓN). */
  inicio: Punto;
  /** Zona de victoria: círculo de salida (B · PORTAL). */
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
  /** Texto del briefing (v2). */
  objetivoFrase: string;
  concepto: string;
  notas: string;
  /** Pesos y umbrales del rango S/A/B/C. */
  pesosRango: PesosRango;
  umbralesRango: UmbralesRango;
  /** Modelo de costo de la integral de línea (por nivel). */
  costo: { k: number; c: number; maxGradiente: number };
  /** Escala dosis: unidades de escudo por (unidad de ∭ρdV · segundo). */
  escalaDosis: number;
}

/** Estado del tutorial del nivel 1 (0 = no iniciado, 3 = completo). */
export interface Tutorial {
  paso: 0 | 1 | 2 | 3;
  omitido: boolean;
}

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
  fase: FaseJuego;
  /** Pausa dentro de VUELO/LABORATORIO. */
  pausado: boolean;
  nave: EstadoNave;
  /** Empuje actual del jugador: componentes en [−1, 1]. */
  empuje: Punto;
  combustible: number;
  /** Radiación instantánea del escudo (unidades/seg). */
  radiacionInstantanea: number;
  /** Radiación total absorbida. */
  radiacionAcumulada: number;
  ruta: RutaActiva | null;
  /** Resultado de la partida (se llena al TERMINAR). */
  resultado: (ResultadoRango & { gano: boolean; motivo: string }) | null;
  /** Puntos crudos de la ruta (polilínea muestreada del editor). */
  rutaDibujada: Punto[] | null;
  /** True dentro del radio de exclusión de una singularidad. */
  enZonaInestable: boolean;
  /** Integral de línea acumulada en vuelo (telemetría). */
  integralAcumulada: number;
  tutorial: Tutorial;
  /** Índice de nivel actual (progresión). */
  indiceNivel: number;
}

/** Fábrica del estado inicial de un nivel. */
export function crearEstado(nivel: Nivel, indiceNivel: number): EstadoJuego {
  return {
    nivel,
    indiceNivel,
    fase: 'planificacion',
    pausado: false,
    nave: { pos: { ...nivel.inicio }, vel: { x: 0, y: 0 } },
    empuje: { x: 0, y: 0 },
    combustible: nivel.combustibleInicial,
    radiacionInstantanea: 0,
    radiacionAcumulada: 0,
    ruta: null,
    resultado: null,
    rutaDibujada: null,
    enZonaInestable: false,
    integralAcumulada: 0,
    tutorial: { paso: 0, omitido: false },
  };
}
