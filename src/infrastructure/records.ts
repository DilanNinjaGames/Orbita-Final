/**
 * Récords y progresión por nivel en localStorage (capa infrastructure).
 * v2: además del récord de combustible, se guardan el mejor RANGO y
 * los niveles superados (desbloqueo del siguiente).
 * try/catch en todo: localStorage puede no existir.
 */
import type { Nivel } from '../application/estado.js';
import type { Rango } from '../application/rango.js';

const PREFIJO = 'orbita-final:';

export interface RecordNivel {
  nivelId: string;
  combustibleRestante: number;
  radiacion: number;
  rango: Rango; // mejor rango obtenido
  fecha: string; // ISO
}

function clave(nivelId: string): string {
  return `${PREFIJO}${nivelId}`;
}

const ORDEN_RANKING: Record<Rango, number> = { S: 4, A: 3, B: 2, C: 1 };

export function guardarRecord(
  nivel: Nivel,
  combustible: number,
  radiacion: number,
  rango: Rango,
): boolean {
  try {
    const previo = leerRecord(nivel.id);
    const mejorCombustible = previo && previo.combustibleRestante >= combustible;
    const mejorRango = previo && ORDEN_RANKING[previo.rango] >= ORDEN_RANKING[rango];
    if (mejorCombustible && mejorRango) return false;
    const record: RecordNivel = {
      nivelId: nivel.id,
      combustibleRestante: Math.max(previo?.combustibleRestante ?? 0, combustible),
      radiacion,
      rango: previo && ORDEN_RANKING[previo.rango] > ORDEN_RANKING[rango] ? previo.rango : rango,
      fecha: new Date().toISOString(),
    };
    localStorage.setItem(clave(nivel.id), JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

export function leerRecord(nivelId: string): RecordNivel | null {
  try {
    const texto = localStorage.getItem(clave(nivelId));
    if (!texto) return null;
    const obj = JSON.parse(texto) as RecordNivel;
    if (typeof obj?.combustibleRestante !== 'number') return null;
    return obj;
  } catch {
    return null;
  }
}

/** Marca un nivel como superado (desbloquea el siguiente). */
export function marcarSuperado(nivelId: string): void {
  try {
    localStorage.setItem(`${PREFIJO}superado:${nivelId}`, '1');
  } catch {
    /* sin almacenamiento: la progresión solo vive en memoria */
  }
}

export function nivelSuperado(nivelId: string): boolean {
  try {
    return localStorage.getItem(`${PREFIJO}superado:${nivelId}`) !== null;
  } catch {
    return false;
  }
}

/**
 * Un nivel está desbloqueado si es el primero o el anterior fue
 * superado (recibe la lista ordenada de niveles).
 */
export function estaDesbloqueado(niveles: readonly Nivel[], indice: number): boolean {
  if (indice <= 0) return true;
  return nivelSuperado(niveles[indice - 1].id);
}

/** Preferencias varias (mute, tutorial, efectos reducidos). */
export function guardarPreferencia(nombre: string, valor: string): void {
  try {
    localStorage.setItem(`${PREFIJO}pref:${nombre}`, valor);
  } catch {
    /* ignorar */
  }
}

export function leerPreferencia(nombre: string, porDefecto: string): string {
  try {
    return localStorage.getItem(`${PREFIJO}pref:${nombre}`) ?? porDefecto;
  } catch {
    return porDefecto;
  }
}
