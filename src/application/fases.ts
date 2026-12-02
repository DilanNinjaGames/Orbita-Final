/**
 * Máquina de estados del juego.
 *
 * MENÚ → BRIEFING → PLANIFICACIÓN → VUELO → RESULTADO
 * (más CÓMO JUGAR y LABORATORIO como ramas laterales).
 *
 * La tabla de transiciones es EXPLÍCITA: una acción ilegal en una
 * fase no tiene efecto (se devuelve la misma fase). Gracias a esto
 * ninguna partida puede empezar sola: VUELO solo se alcanza con la
 * acción LANZAR, que emite exclusivamente el jugador.
 */

export type FaseJuego =
  | 'menu'
  | 'comoJugar'
  | 'briefing'
  | 'planificacion'
  | 'vuelo'
  | 'resultado'
  | 'laboratorio';

export type Accion =
  | 'JUGAR' // menú → briefing del nivel elegido
  | 'ABRIR_COMO_JUGAR'
  | 'CERRAR_COMO_JUGAR'
  | 'EMPEZAR' // briefing → planificación
  | 'LANZAR' // planificación → vuelo
  | 'PAUSAR' // vuelo ⇄ (flag pausado)
  | 'REANUDAR'
  | 'ABORTAR' // abortar ruta (queda en vuelo, control manual)
  | 'TERMINAR' // vuelo → resultado (victoria o derrota)
  | 'REINTENTAR' // resultado → planificación
  | 'SIGUIENTE' // resultado → briefing siguiente / menú
  | 'AL_MENU' // cualquier pantalla → menú
  | 'ENTRAR_LAB' // menú → laboratorio
  | 'SALIR_LAB';

/** Tabla de transiciones legales. */
const TRANSICIONES: Record<FaseJuego, Partial<Record<Accion, FaseJuego>>> = {
  menu: {
    JUGAR: 'briefing',
    ABRIR_COMO_JUGAR: 'comoJugar',
    ENTRAR_LAB: 'laboratorio',
  },
  comoJugar: {
    CERRAR_COMO_JUGAR: 'menu',
    AL_MENU: 'menu',
  },
  briefing: {
    EMPEZAR: 'planificacion',
    AL_MENU: 'menu',
  },
  planificacion: {
    LANZAR: 'vuelo',
    AL_MENU: 'menu',
  },
  vuelo: {
    TERMINAR: 'resultado',
    AL_MENU: 'menu',
  },
  laboratorio: {
    SALIR_LAB: 'menu',
    AL_MENU: 'menu',
  },
  resultado: {
    REINTENTAR: 'planificacion',
    SIGUIENTE: 'briefing',
    AL_MENU: 'menu',
  },
};

/**
 * Aplica una acción sobre la fase actual. Acción ilegal ⇒ misma fase
 * (la llamada es segura y no rompe el flujo).
 */
export function transicion(fase: FaseJuego, accion: Accion): FaseJuego {
  return TRANSICIONES[fase][accion] ?? fase;
}

/** Fases en las que la simulación física debe correr. */
export function simula(fase: FaseJuego, pausado: boolean): boolean {
  return (fase === 'vuelo' || fase === 'laboratorio') && !pausado;
}

/** Fases que muestran el canvas del mundo. */
export function muestraMundo(fase: FaseJuego): boolean {
  return fase === 'planificacion' || fase === 'vuelo' || fase === 'laboratorio';
}
