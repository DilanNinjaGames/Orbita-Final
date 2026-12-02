/**
 * HUD: barras y números de combustible, radiación y límite detectado.
 * Es DOM simple (HTML + CSS) sobre el canvas, sin framework.
 */
import { gradiente } from '../domain/calculus/derivadas.js';
import { construirCampo } from '../domain/calculus/campo.js';
import { estimarLimite } from '../domain/calculus/limites.js';
import type { EstadoJuego } from '../application/estado.js';

export interface Hud {
  actualizar(estado: EstadoJuego, costoPrevisto: { trapecio: number; simpson: number } | null): void;
  root: HTMLElement;
}

function crearBarra(clase: string, etiqueta: string, valor: number, max: number, texto: string): HTMLElement {
  const fila = document.createElement('div');
  fila.className = `hud-fila ${clase}`;
  const porcentaje = Math.max(0, Math.min(100, (valor / max) * 100));
  fila.innerHTML = `
    <div class="hud-etiqueta">${etiqueta}</div>
    <div class="hud-barra"><div class="hud-relleno" style="width:${porcentaje.toFixed(1)}%"></div></div>
    <div class="hud-valor">${texto}</div>
  `;
  return fila;
}

export function crearHud(): Hud {
  const root = document.createElement('div');
  root.id = 'hud';

  const barras = document.createElement('div');
  barras.id = 'hud-barras';
  const info = document.createElement('div');
  info.id = 'hud-info';
  root.append(barras, info);

  return {
    root,
    actualizar(estado: EstadoJuego, costo): void {
      const nivel = estado.nivel;
      barras.innerHTML = '';
      barras.append(
        crearBarra(
          'combustible',
          '⛽ Combustible',
          estado.combustible,
          nivel.combustibleInicial,
          `${estado.combustible.toFixed(1)} / ${nivel.combustibleInicial}`,
        ),
      );
      barras.append(
        crearBarra(
          'radiacion',
          '☢ Radiación',
          estado.radiacionAcumulada,
          nivel.radiacionMaxima,
          `${estado.radiacionAcumulada.toFixed(2)} / ${nivel.radiacionMaxima}`,
        ),
      );

      // Límite detectado cerca de la nave. Prioridad: PORTAL (discontinuidad
      // evitable del campo f) sobre la zona inestable (1/(d²) divergente).
      const campo = construirCampo(nivel.fuentes);
      let textoLimite = '—';
      const portalCercano = nivel.portales.find(
        (p) => Math.hypot(p.x - estado.nave.pos.x, p.y - estado.nave.pos.y) < 120,
      );
      if (portalCercano) {
        // g = f salvo en el centro del portal (no definida): si el
        // límite existe, es una discontinuidad EVITABLE.
        const g = (x: number, y: number): number => {
          if (x === portalCercano.x && y === portalCercano.y) return NaN;
          return campo(x, y);
        };
        const res = estimarLimite(g, portalCercano.x, portalCercano.y, {
          umbralDivergencia: 1e8,
          toleranciaTrayectorias: 1,
        });
        textoLimite =
          res.tipo === 'existe'
            ? `existe: ${res.valor.toFixed(2)} → PORTAL (discontinuidad evitable)`
            : 'portal no verificado';
      } else {
        const cerca = fuenteMasCercana(nivel, estado);
        if (cerca && cerca.tipo === 'agujero') {
          const g = (x: number, y: number): number => {
            const d2 = (x - cerca.x) ** 2 + (y - cerca.y) ** 2;
            return 1 / d2;
          };
          const res = estimarLimite(g, cerca.x, cerca.y);
          textoLimite = textoResultadoLimite(res);
        }
      }
      const avisoInestable = estado.enZonaInestable
        ? `<div class="aviso">⚠ ZONA INESTABLE: 1/(d²) diverge — el escudo sufre daño, ¡aléjate!</div>`
        : '';
      info.innerHTML = `
        <div><strong>Nivel:</strong> ${nivel.nombre}</div>
        <div><strong>Límite cercano:</strong> ${textoLimite}</div>
        <div><strong>‖∇f‖:</strong> ${gradiente(campo, estado.nave.pos.x, estado.nave.pos.y, 1).magnitud.toFixed(4)}</div>
        <div><strong>Radiación inst. (Riemann):</strong> ${estado.radiacionInstantanea.toFixed(4)} u/s</div>
        ${costo ? `<div><strong>Costo previsto:</strong> trapecio ${costo.trapecio.toFixed(2)} · Simpson ${costo.simpson.toFixed(2)}</div>` : ''}
        ${avisoInestable}
      `;
    },
  };
}

function fuenteMasCercana(nivel: EstadoJuego['nivel'], estado: EstadoJuego) {
  let mejor = null as null | (typeof nivel.fuentes)[number];
  let mejorD = Infinity;
  for (const f of nivel.fuentes) {
    const d = Math.hypot(f.x - estado.nave.pos.x, f.y - estado.nave.pos.y);
    if (d < mejorD) {
      mejorD = d;
      mejor = f;
    }
  }
  return mejor;
}

function textoResultadoLimite(res: ReturnType<typeof estimarLimite>): string {
  switch (res.tipo) {
    case 'diverge':
      return 'DIVERGE (zona inestable)';
    case 'noExiste':
      return 'NO EXISTE (según trayectoria)';
    case 'existe':
      return `existe: ${res.valor.toExponential(2)}`;
  }
}
