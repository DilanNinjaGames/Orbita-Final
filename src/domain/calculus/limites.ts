/**
 * Límites de funciones de dos variables por TRAYECTORIAS.
 *
 * CONCEPTO: lim_{(x,y)→(a,b)} g(x, y) = L si g(x,y) → L por CUALQUIER
 * camino que llegue a (a, b). Estrategia numérica:
 *   1. Elegir trayectorias: rectas con ángulos distintos
 *      (0, π/4, π/2, 3π/4) y una parábola y = b + (x−a)².
 *   2. Evaluar g en puntos sobre cada trayectoria con radios
 *      decrecientes r_k = 2^−k, k = 0..10.
 *   3. Por trayectoria, estimar el valor límite extrapolando con los
 *      dos últimos radios (extrapolación tipo Richardson simple:
 *      valor ≈ 2·g(r_min) − g(2·r_min), que cancela el término lineal
 *      en r del error).
 *   4. Clasificar:
 *      - "diverge": algún |valor| supera el umbral (1e6) cerca del punto.
 *      - "noExiste": la dispersión entre trayectorias supera la
 *        tolerancia (1e-3) — el límite depende del camino.
 *      - "existe": valor = media de las trayectorias.
 *
 * Aplicación al juego:
 *   - Zonas inestables: g = 1/(x²+y²) diverge ⇒ radio de exclusión.
 *   - Portales: discontinuidad evitable (límite existe pero g no está
 *     definida en el punto) ⇒ teletransporte con velocidad adecuada.
 *
 * Temario: límites y continuidad en varias variables.
 */
import type { CampoEscalar, OpcionesLimite, ResultadoLimite } from './tipos.js';

/** Radios por defecto: 1, 1/2, 1/4, ..., 1/1024. */
export const RADIOS_POR_DEFECTO = Array.from({ length: 11 }, (_, k) => Math.pow(2, -k));

const ANGULOS = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4];

interface Trayectoria {
  nombre: string;
  /** Devuelve el punto de la trayectoria a distancia r del centro (a, b). */
  punto: (r: number) => { x: number; y: number };
}

function construirTrayectorias(a: number, b: number): Trayectoria[] {
  const trayectorias: Trayectoria[] = ANGULOS.map((ang) => ({
    nombre: `recta θ=${(ang * 180) / Math.PI}°`,
    punto: (r: number) => ({ x: a + r * Math.cos(ang), y: b + r * Math.sin(ang) }),
  }));
  // Parábola: y = b + (x − a)², aproximada con x = a − √r·signo para
  // que la distancia al centro sea ~r cuando r es pequeño.
  trayectorias.push({
    nombre: 'parábola',
    punto: (r: number) => {
      const t = Math.sqrt(r);
      return { x: a - t, y: b + t * t };
    },
  });
  return trayectorias;
}

/**
 * Estima el límite de g cuando (x, y) → (a, b).
 *
 * g puede lanzar o devolver NaN en el punto central (discontinuidad
 * evitable): solo se evalúa en puntos ≠ (a, b).
 */
export function estimarLimite(
  g: CampoEscalar,
  a: number,
  b: number,
  opciones: OpcionesLimite = {},
): ResultadoLimite {
  const {
    radios = RADIOS_POR_DEFECTO,
    umbralDivergencia = 1e6,
    toleranciaTrayectorias = 1e-3,
  } = opciones;

  const trayectorias = construirTrayectorias(a, b);
  const valores: { nombre: string; valor: number }[] = [];
  let diverge = false;

  for (const tr of trayectorias) {
    let valorFinal = NaN;
    for (let i = 0; i < radios.length; i++) {
      const p = tr.punto(radios[i]);
      const valor = g(p.x, p.y);
      if (Number.isFinite(valor)) {
        if (Math.abs(valor) > umbralDivergencia) {
          diverge = true; // se dispara cerca del punto
          break;
        }
        // Extrapolación lineal en r con los dos últimos radios:
        // valor ≈ 2·g(r_k) − g(r_{k−1}) cancela el error O(r).
        if (i >= 1 && Number.isFinite(valorFinal)) {
          const previo = tr.punto(radios[i - 1]);
          const gPrevio = g(previo.x, previo.y);
          if (Number.isFinite(gPrevio) && Math.abs(gPrevio) < umbralDivergencia) {
            valorFinal = 2 * valor - gPrevio;
            continue;
          }
        }
        valorFinal = valor;
      }
    }
    if (!Number.isFinite(valorFinal) || Math.abs(valorFinal) > umbralDivergencia) {
      diverge = true;
    } else {
      valores.push({ nombre: tr.nombre, valor: valorFinal });
    }
    if (diverge) break;
  }

  if (diverge) return { tipo: 'diverge' };
  if (valores.length < 2) return { tipo: 'diverge' };

  const media = valores.reduce((s, v) => s + v.valor, 0) / valores.length;
  const dispersion = Math.max(...valores.map((v) => Math.abs(v.valor - media)));

  if (dispersion > toleranciaTrayectorias) {
    return { tipo: 'noExiste', valoresPorTrayectoria: valores };
  }
  return { tipo: 'existe', valor: media };
}

/**
 * Detecta un PORTAL: discontinuidad evitable en (a, b).
 * El límite existe pero g no está definida (o es NaN) exactamente ahí.
 * Devuelve el valor del límite si es portal, null en caso contrario.
 */
export function esPortal(
  g: CampoEscalar,
  a: number,
  b: number,
  opciones?: OpcionesLimite,
): { valor: number } | null {
  // g puede no estar definida en el punto (devolver NaN o lanzar):
  // eso es exactamente lo que hace un portal.
  let definida: boolean;
  try {
    definida = Number.isFinite(g(a, b));
  } catch {
    definida = false;
  }
  if (definida) return null;
  const limite = estimarLimite(g, a, b, opciones);
  if (limite.tipo === 'existe') return { valor: limite.valor };
  return null;
}
