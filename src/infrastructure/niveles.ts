/**
 * Carga y validación de niveles (capa infrastructure).
 *
 * Los JSON se IMPORTAN desde src/ (Vite los empaqueta con la base
 * correcta, compatible con GitHub Pages). Cada nivel se valida con
 * guards tipados antes de llegar a application.
 */
import raw1 from './niveles/nivel1.json';
import raw2 from './niveles/nivel2.json';
import raw3 from './niveles/nivel3.json';
import type { Nivel, Roca } from '../application/estado.js';
import { PESOS_POR_DEFECTO, UMBRALES_POR_DEFECTO } from '../application/rango.js';

/** Defaults del modelo de costo (Bug 1: gradiente acotado). */
export const COSTO_POR_DEFECTO = { k: 0.02, c: 0.3, maxGradiente: 0.2 };
/** Default de escala de dosis (Bug 3). */
export const ESCALA_DOSIS_POR_DEFECTO = 7e-4;

/** Registros crudos (mismos campos que Nivel). */
const CRUDOS: unknown[] = [raw1, raw2, raw3];

function esNumero(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function esPunto(v: unknown): v is { x: number; y: number } {
  return (
    typeof v === 'object' && v !== null && esNumero((v as { x: unknown }).x) && esNumero((v as { y: unknown }).y)
  );
}

/** Validador estructural: lanza Error descriptivo si el JSON está mal. */
export function validarNivel(raw: unknown, indice: number): Nivel {
  if (typeof raw !== 'object' || raw === null) throw new Error(`Nivel ${indice}: no es un objeto`);
  const r = raw as Record<string, unknown>;
  const fallos: string[] = [];
  const requiere = (campo: string, cond: boolean) => {
    if (!cond) fallos.push(campo);
  };
  requiere('id', typeof r.id === 'string');
  requiere('nombre', typeof r.nombre === 'string');
  requiere('ancho', esNumero(r.ancho));
  requiere('alto', esNumero(r.alto));
  requiere('inicio', esPunto(r.inicio));
  requiere(
    'salida',
    typeof r.salida === 'object' && r.salida !== null && esPunto(r.salida) && esNumero((r.salida as { radio?: unknown }).radio),
  );
  requiere('fuentes', Array.isArray(r.fuentes));
  requiere('nebulosas', Array.isArray(r.nebulosas));
  requiere('portales', Array.isArray(r.portales));
  requiere('radioAgujero', esNumero(r.radioAgujero));
  requiere('combustibleInicial', esNumero(r.combustibleInicial));
  requiere('radiacionMaxima', esNumero(r.radiacionMaxima));
  requiere('radioEscudo', esNumero(r.radioEscudo));
  if (fallos.length) throw new Error(`Nivel ${indice}: campos inválidos: ${fallos.join(', ')}`);
  // Campos de texto y de rango: con defaults si faltan en el JSON.
  const nivel = r as unknown as Partial<Nivel>;
  return {
    ...(r as unknown as Nivel),
    objetivoFrase: typeof r.objetivoFrase === 'string' ? r.objetivoFrase : 'Lleva la sonda de la Estación A al Portal B',
    concepto: typeof r.concepto === 'string' ? r.concepto : 'Campo escalar y gradiente',
    notas: typeof r.notas === 'string' ? r.notas : '',
    pesosRango: nivel.pesosRango ?? PESOS_POR_DEFECTO,
    umbralesRango: nivel.umbralesRango ?? UMBRALES_POR_DEFECTO,
    costo: nivel.costo ?? COSTO_POR_DEFECTO,
    escalaDosis: nivel.escalaDosis ?? ESCALA_DOSIS_POR_DEFECTO,
    rocas: Array.isArray(r.rocas) ? (r.rocas as Roca[]) : [],
    maxNodosControl: esNumero(r.maxNodosControl) ? (r.maxNodosControl as number) : 6,
  };
}

const NIVELES: Nivel[] = CRUDOS.map(validarNivel);

/** Lista de niveles (no mutar). */
export function listarNiveles(): readonly Nivel[] {
  return NIVELES;
}

/** Nivel por índice (0-based). */
export function cargarNivel(indice: number): Nivel {
  if (indice < 0 || indice >= NIVELES.length) throw new Error(`No existe el nivel ${indice}`);
  return NIVELES[indice];
}

/**
 * Ruta de referencia del nivel (nodos Catmull-Rom guardados en el JSON).
 * Devuelve null si el nivel no tiene rutaReferencia.
 */
export function rutaReferencia(indice: number): { x: number; y: number }[] | null {
  const raw = CRUDOS[indice] as Record<string, unknown> | undefined;
  if (!raw) return null;
  const ref = raw['rutaReferencia'];
  if (!Array.isArray(ref)) return null;
  return ref as { x: number; y: number }[];
}
