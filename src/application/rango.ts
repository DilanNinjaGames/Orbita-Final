/**
 * Rango de desempeño S/A/B/C.
 *
 * Score = pesoCombustible·(combustibleRestante/combustibleInicial)
 *       + pesoEscudo·(1 − radiación/radiaciónMaxima)
 *
 * Pesos y umbrales configurables por nivel (JSON). Por defecto
 * 60% combustible ahorrado + 40% escudo restante, con umbrales
 * S ≥ 0.75, A ≥ 0.55, B ≥ 0.35 (C para el resto).
 */
export interface PesosRango {
  combustible: number;
  escudo: number;
}

export interface UmbralesRango {
  S: number;
  A: number;
  B: number;
}

export const PESOS_POR_DEFECTO: PesosRango = { combustible: 0.6, escudo: 0.4 };
export const UMBRALES_POR_DEFECTO: UmbralesRango = { S: 0.75, A: 0.55, B: 0.35 };

export type Rango = 'S' | 'A' | 'B' | 'C';

export interface ResultadoRango {
  score: number; // 0..1
  rango: Rango;
  combustibleAhorrado: number; // 0..1
  escudoRestante: number; // 0..1
}

export function calcularRango(
  combustible: number,
  combustibleInicial: number,
  radiacion: number,
  radiacionMaxima: number,
  pesos: PesosRango = PESOS_POR_DEFECTO,
  umbrales: UmbralesRango = UMBRALES_POR_DEFECTO,
): ResultadoRango {
  const combustibleAhorrado = Math.max(0, Math.min(1, combustible / (combustibleInicial || 1)));
  const escudoRestante = Math.max(0, Math.min(1, 1 - radiacion / (radiacionMaxima || 1)));
  const score = Math.max(
    0,
    Math.min(1, pesos.combustible * combustibleAhorrado + pesos.escudo * escudoRestante),
  );
  let rango: Rango = 'C';
  if (score >= umbrales.S) rango = 'S';
  else if (score >= umbrales.A) rango = 'A';
  else if (score >= umbrales.B) rango = 'B';
  return { score, rango, combustibleAhorrado, escudoRestante };
}
