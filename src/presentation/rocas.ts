/**
 * Render de rocas (asteroides) en Canvas 2D.
 *
 * Aspecto: polígono irregular de 7–10 vértices con radios variables,
 * relleno en tonos marrón/naranja oscuro y borde luminoso tenue.
 * Se distingue visualmente de los agujeros negros (negro + acreción
 * brillante) y de los cubos/zonas magnéticas (cian).
 *
 * La forma es DETERMINISTA: se genera con el LCG de domain/triple a
 * partir del id de la roca (semilla numérica), de modo que siempre
 * tiene la misma forma para el mismo id.
 *
 * La rotación es lenta y continua: ángulo = t · velocidadRotacion.
 * La velocidadRotacion se deriva de la semilla (no viene del JSON).
 */
import { crearLCG } from '../domain/calculus/triple.js';
import { posRoca, type Roca } from '../application/estado.js';

/** Convierte el id string en semilla numérica. */
function semillaDeId(id: string): number {
  let h = 0xdeadbeef;
  for (let i = 0; i < id.length; i++) {
    h = Math.imul(h ^ id.charCodeAt(i), 0x9e3779b9);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

interface FormaRoca {
  nVertices: number;
  radios: number[];        // relativo a radioColision
  velocidadRotacion: number; // rad/s
}

const CACHE_FORMAS = new Map<string, FormaRoca>();

function formaDeRoca(roca: Roca): FormaRoca {
  if (CACHE_FORMAS.has(roca.id)) return CACHE_FORMAS.get(roca.id)!;
  const lcg = crearLCG(semillaDeId(roca.id));
  const nVertices = 7 + Math.floor(lcg() * 4); // 7..10
  const radios: number[] = Array.from({ length: nVertices }, () => 0.65 + lcg() * 0.70);
  const velocidadRotacion = 0.10 + lcg() * 0.12; // 0.10..0.22 rad/s
  const forma: FormaRoca = { nVertices, radios, velocidadRotacion };
  CACHE_FORMAS.set(roca.id, forma);
  return forma;
}

/**
 * Dibuja todas las rocas del nivel.
 * @param t  Tiempo visual del frame loop (segundos desde el inicio).
 * @param tiempoVuelo  Tiempo de simulación (para posiciones orbitales en VUELO).
 *   En PLANIFICACIÓN se usa t para las posiciones estimadas de las rocas
 *   con órbita (cada roca en el instante en que la nave pasaría por ella).
 *   Por simplicidad del render, en PLANIFICACIÓN se usa t directamente;
 *   la advertencia de colisión sí usa el tiempo estimado por distancia.
 */
export function dibujarRocas(
  ctx: CanvasRenderingContext2D,
  rocas: readonly Roca[],
  t: number,
  tiempoSimulacion: number,
  enVuelo: boolean,
): void {
  for (const roca of rocas) {
    const tPos = enVuelo ? tiempoSimulacion : t;
    const pos = posRoca(roca, tPos);
    dibujarRoca(ctx, roca, pos.x, pos.y, t);
  }
}

function dibujarRoca(
  ctx: CanvasRenderingContext2D,
  roca: Roca,
  cx: number,
  cy: number,
  t: number,
): void {
  const forma = formaDeRoca(roca);
  const R = roca.radioColision;
  const ang0 = t * forma.velocidadRotacion;

  ctx.save();
  ctx.translate(cx, cy);

  // ── Halo exterior tenue ──────────────────────────────────────────────────
  const halo = ctx.createRadialGradient(0, 0, R * 0.8, 0, 0, R * 2.0);
  halo.addColorStop(0, 'rgba(180, 100, 30, 0.12)');
  halo.addColorStop(1, 'rgba(120, 60, 10, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, R * 2.0, 0, Math.PI * 2);
  ctx.fill();

  // ── Polígono irregular ──────────────────────────────────────────────────
  ctx.beginPath();
  for (let i = 0; i < forma.nVertices; i++) {
    const theta = ang0 + (i / forma.nVertices) * Math.PI * 2;
    const r = R * forma.radios[i];
    const x = r * Math.cos(theta);
    const y = r * Math.sin(theta);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();

  // Relleno: gradiente radial marrón/naranja oscuro (nunca negro puro).
  const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
  fill.addColorStop(0,   '#7a4820');   // marrón medio en el centro
  fill.addColorStop(0.6, '#5a3010');   // marrón oscuro
  fill.addColorStop(1,   '#3a1e08');   // marrón muy oscuro en el borde
  ctx.fillStyle = fill;
  ctx.fill();

  // Borde luminoso tenue (naranja cálido, NO cian/azul).
  ctx.strokeStyle = 'rgba(220, 140, 60, 0.75)';
  ctx.lineWidth = 1.8;
  ctx.shadowBlur = 8;
  ctx.shadowColor = 'rgba(220, 140, 60, 0.45)';
  ctx.stroke();
  ctx.shadowBlur = 0;

  // ── Cráteres superficiales (círculos pequeños) ──────────────────────────
  const lcg = crearLCG(semillaDeId(roca.id) + 1);
  const nCrateres = 2 + Math.floor(lcg() * 3); // 2..4
  for (let k = 0; k < nCrateres; k++) {
    const thetaC = lcg() * Math.PI * 2;
    const rC = R * (0.3 + lcg() * 0.4);
    const radiusC = R * (0.08 + lcg() * 0.12);
    ctx.beginPath();
    ctx.arc(rC * Math.cos(thetaC + ang0 * 0.3), rC * Math.sin(thetaC + ang0 * 0.3), radiusC, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30, 15, 5, 0.5)';
    ctx.fill();
  }

  ctx.restore();
}
