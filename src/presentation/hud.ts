/**
 * HUD v2: barras con cambio de color, telemetría en vivo (10 Hz) y
 * alertas priorizadas. DOM simple sin framework.
 */
import { gradiente } from '../domain/calculus/derivadas.js';
import { evaluarCampo } from '../domain/calculus/campo.js';
import { estimarLimite } from '../domain/calculus/limites.js';
import { RADIO_ZONA_INESTABLE } from '../application/bucle.js';
import type { CampoEscalar } from '../domain/calculus/tipos.js';
import type { EstadoJuego } from '../application/estado.js';

export interface Hud {
  actualizar(estado: EstadoJuego, telemetria: Telemetria, alerta: string | null): void;
  root: HTMLElement;
}

export interface Telemetria {
  f: number;
  gx: number;
  gy: number;
  magnitud: number;
  integralAcumulada: number;
  radiacionInstantanea: number;
  limiteCercano: string;
}

export function telemetriaDe(estado: EstadoJuego, campo: CampoEscalar): Telemetria {
  const nivel = estado.nivel;
  const { x, y } = estado.nave.pos;
  const g = gradiente(campo, x, y, 1);
  // Radar de límites: portal cercano (discontinuidad evitable) o
  // singularidad (divergencia).
  let limiteCercano = '—';
  const portal = nivel.portales.find((p) => Math.hypot(p.x - x, p.y - y) < 120);
  if (portal) {
    const gn = (px: number, py: number): number =>
      px === portal.x && py === portal.y ? NaN : campo(px, py);
    const res = estimarLimite(gn, portal.x, portal.y, { umbralDivergencia: 1e8, toleranciaTrayectorias: 1 });
    limiteCercano =
      res.tipo === 'existe'
        ? `existe: ${res.valor.toFixed(2)} → PORTAL`
        : 'portal no verificado';
  } else {
    const ag = nivel.fuentes.find((f) => f.tipo === 'agujero' && Math.hypot(f.x - x, f.y - y) < 250);
    if (ag) {
      const d = Math.hypot(x - ag.x, y - ag.y);
      limiteCercano = d < RADIO_ZONA_INESTABLE(nivel.radioAgujero) ? 'DIVERGE (zona inestable)' : 'diverge al acercarse';
    }
  }
  return {
    f: evaluarCampo(campo, { x, y }),
    gx: g.gx,
    gy: g.gy,
    magnitud: g.magnitud,
    integralAcumulada: estado.integralAcumulada,
    radiacionInstantanea: estado.radiacionInstantanea,
    limiteCercano,
  };
}

function colorBarra(fraccion: number): string {
  if (fraccion > 0.5) return '#3ee06f';
  if (fraccion > 0.25) return '#ffd23e';
  return '#ff5544';
}

function crearBarra(id: string, etiqueta: string, fraccion: number, texto: string): HTMLElement {
  const fila = document.createElement('div');
  fila.className = 'hud-fila';
  fila.innerHTML = `
    <div class="hud-etiqueta" title="${etiqueta}">${etiqueta}</div>
    <div class="hud-barra"><div class="hud-relleno" style="width:${(fraccion * 100).toFixed(1)}%;background:${colorBarra(fraccion)}"></div></div>
    <div class="hud-valor">${texto}</div>`;
  void id;
  return fila;
}

const SIMBOLOS: [string, string][] = [
  ['f(x,y)', 'Valor del campo escalar (potencial) en la posición de la nave'],
  ['∂f/∂x', 'Derivada parcial respecto a x, por diferencias centrales'],
  ['∂f/∂y', 'Derivada parcial respecto a y, por diferencias centrales'],
  ['‖∇f‖', 'Magnitud del gradiente: lo empinado del campo aquí'],
  ['∫ línea', 'Integral de línea acumulada: combustible gastado en la ruta'],
  ['∭ escudo', 'Integral triple de densidad dentro de la bola del escudo (Riemann esférico)'],
  ['límite', 'Límite del campo cerca de la nave, estimado por trayectorias'],
];

export function crearHud(): Hud {
  const root = document.createElement('div');
  root.id = 'hud';
  const barras = document.createElement('div');
  barras.id = 'hud-barras';
  const alerta = document.createElement('div');
  alerta.id = 'hud-alerta';
  alerta.hidden = true;
  const info = document.createElement('div');
  info.id = 'hud-info';
  root.append(barras, alerta, info);

  return {
    root,
    actualizar(estado, tel, textoAlerta): void {
      const nivel = estado.nivel;
      const fracComb = Math.max(0, estado.combustible / nivel.combustibleInicial);
      const fracEsc = Math.max(0, 1 - estado.radiacionAcumulada / nivel.radiacionMaxima);
      barras.innerHTML = '';
      barras.append(
        crearBarra('combustible', '⛽ Combustible', fracComb, `${estado.combustible.toFixed(1)} / ${nivel.combustibleInicial}`),
      );
      barras.append(
        crearBarra('escudo', '🛡 Escudo', fracEsc, `${(fracEsc * 100).toFixed(0)}% (${estado.radiacionAcumulada.toFixed(2)} / ${nivel.radiacionMaxima})`),
      );

      alerta.hidden = !textoAlerta;
      alerta.textContent = textoAlerta ?? '';

      info.innerHTML = SIMBOLOS.map(
        ([sim, desc]) => `<span class="sim" title="${desc}">${sim}</span>`,
      ).join(' ') + `
        <div class="tel-grid">
          <div><span class="sim" title="${SIMBOLOS[0][1]}">f(x,y)</span> = ${tel.f.toFixed(2)}</div>
          <div><span class="sim" title="${SIMBOLOS[1][1]}">∂f/∂x</span> = ${tel.gx.toFixed(4)}</div>
          <div><span class="sim" title="${SIMBOLOS[2][1]}">∂f/∂y</span> = ${tel.gy.toFixed(4)}</div>
          <div><span class="sim" title="${SIMBOLOS[3][1]}">‖∇f‖</span> = ${tel.magnitud.toFixed(4)}</div>
          <div><span class="sim" title="${SIMBOLOS[4][1]}">∫línea</span> = ${tel.integralAcumulada.toFixed(2)}</div>
          <div><span class="sim" title="${SIMBOLOS[5][1]}">∭escudo</span> = ${tel.radiacionInstantanea.toFixed(4)} u/s</div>
          <div><span class="sim" title="${SIMBOLOS[6][1]}">límite</span> = ${tel.limiteCercano}</div>
        </div>`;
    },
  };
}
