/**
 * Récords por nivel en localStorage (capa infrastructure).
 * try/catch en todo: localStorage puede no existir (SSR, navegadores
 * con almacenamiento bloqueado).
 */
import type { Nivel } from '../application/estado.js';

const PREFIJO = 'orbita-final:';

export interface RecordNivel {
  nivelId: string;
  combustibleRestante: number;
  radiacion: number;
  fecha: string; // ISO
}

function clave(nivelId: string): string {
  return `${PREFIJO}${nivelId}`;
}

export function guardarRecord(nivel: Nivel, combustible: number, radiacion: number): boolean {
  try {
    const previo = leerRecord(nivel.id);
    // Un mejor récord es el que conserva más combustible.
    if (previo && previo.combustibleRestante >= combustible) return false;
    const record: RecordNivel = {
      nivelId: nivel.id,
      combustibleRestante: combustible,
      radiacion,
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
