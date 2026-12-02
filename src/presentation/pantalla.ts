/**
 * Gerente de pantallas DOM (capa presentation).
 * Construye y destruye el DOM de cada fase con FUNDIDO (transición
 * de opacidad 300 ms). El canvas central persiste entre fases.
 */
import type { Nivel } from '../application/estado.js';
import { listarNiveles } from '../infrastructure/niveles.js';
import { estaDesbloqueado, leerRecord, nivelSuperado } from '../infrastructure/records.js';
import { PRESETS_LAB, type PresetLab } from '../infrastructure/laboratorio.js';

export interface BotonesResultado {
  onReintentar: () => void;
  onSiguiente: (() => void) | null; // null si no hay siguiente
  onMenu: () => void;
}

export interface ResultadoPantalla {
  gano: boolean;
  motivo: string;
  combustibleAhorrado: number;
  escudoRestante: number;
  score: number;
  rango: 'S' | 'A' | 'B' | 'C';
}

function panel(clase: string): HTMLElement {
  const el = document.createElement('div');
  el.className = `pantalla ${clase}`;
  return el;
}

function boton(texto: string, onClick: () => void, ariaLabel?: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = texto;
  b.onclick = onClick;
  if (ariaLabel) b.setAttribute('aria-label', ariaLabel);
  return b;
}

/** Muestra con fundido un elemento overlay. */
export function aparecer(el: HTMLElement): void {
  el.classList.add('visible');
}

/** Oculta con fundido y elimina al terminar. */
export function desaparecer(el: HTMLElement, alFinal?: () => void): void {
  el.classList.remove('visible');
  window.setTimeout(() => {
    el.remove();
    alFinal?.();
  }, 320);
}

/** MENÚ: título, JUGAR (selector de niveles), CÓMO JUGAR, LABORATORIO. */
export function pantallaMenu(
  alJugar: (indice: number) => void,
  alComoJugar: () => void,
  alLaboratorio: () => void,
  alMute: () => void,
): HTMLElement {
  const el = panel('menu');
  const niveles = listarNiveles();
  const items = niveles
    .map((nivel, i) => {
      const desbloqueado = estaDesbloqueado(niveles, i);
      const record = leerRecord(nivel.id);
      const estado = nivelSuperado(nivel.id)
        ? `<span class="record">★ ${record ? `mejor rango ${record.rango} · ${record.combustibleRestante.toFixed(1)} combustible` : 'superado'}</span>`
        : desbloqueado
          ? '<span class="record">disponible</span>'
          : '<span class="bloqueado">🔒 supera el nivel anterior</span>';
      return `<button class="nivel ${desbloqueado ? '' : 'bloqueado'}" data-i="${i}" ${desbloqueado ? '' : 'disabled'}>
        <strong>${nivel.nombre}</strong><br>${estado}</button>`;
    })
    .join('');
  el.innerHTML = `
    <h1 class="titulo">ÓRBITA FINAL</h1>
    <p class="sub">Escapa del sector: agujeros negros, nebulosas y campos magnéticos.
    El cálculo es el motor del juego.</p>
    <div class="menu-acciones">
      <button id="btn-como" aria-label="Cómo jugar">CÓMO JUGAR</button>
      <button id="btn-lab" aria-label="Entrar al laboratorio">LABORATORIO</button>
      <button id="btn-mute" aria-label="Silenciar o activar audio">🔊</button>
    </div>
    <div class="menu-niveles">${items}</div>`;
  el.querySelector('#btn-como')!.addEventListener('click', alComoJugar);
  el.querySelector('#btn-lab')!.addEventListener('click', alLaboratorio);
  el.querySelector('#btn-mute')!.addEventListener('click', alMute);
  el.querySelectorAll<HTMLButtonElement>('.nivel:not(.bloqueado)').forEach((b) => {
    b.addEventListener('click', () => alJugar(Number(b.dataset.i)));
  });
  return el;
}

/** CÓMO JUGAR. */
export function pantallaComoJugar(alCerrar: () => void): HTMLElement {
  const el = panel('comoJugar');
  el.innerHTML = `
    <h2>Cómo jugar</h2>
    <div class="ayuda">
      <p><strong>Meta:</strong> lleva la sonda de la <em>Estación A</em> al <em>Portal B</em>.</p>
      <p><strong>Planificación:</strong> arrastra los nodos de la ruta y observa el costo (integral de línea). Verde = barato, rojo = caro.</p>
      <p><strong>LANZAR:</strong> la nave recorre la ruta. Pausa con ESPACIO, corrige con WASD.</p>
      <p><strong>Pierdes</strong> si el combustible llega a 0, el escudo satura de radiación (∭ ρ dV) o caes en un agujero negro.</p>
      <p><strong>Radar:</strong> flechas roja (∂f/∂x), azul (∂f/∂y) y blanca (fuerza −∇f).</p>
      <p><strong>Portales</strong> (círculo punteado): discontinuidad evitable; entra con velocidad adecuada para teletransportarte.</p>
      <p><strong>Zona naranja:</strong> el límite 1/(d²) diverge: daño continuo al escudo.</p>
    </div>`;
  el.appendChild(boton('VOLVER', alCerrar, 'Volver al menú'));
  return el;
}

/** BRIEFING del nivel. */
export function pantallaBriefing(nivel: Nivel, alEmpezar: () => void, alMenu: () => void): HTMLElement {
  const el = panel('briefing');
  el.innerHTML = `
    <h2>${nivel.nombre}</h2>
    <p class="objetivo">🎯 ${nivel.objetivoFrase}</p>
    <div class="concepto"><strong>Concepto de Cálculo 2:</strong> ${nivel.concepto}</div>
    ${nivel.notas ? `<div class="notas">${nivel.notas}</div>` : ''}
    <div class="datos-nivel">⛽ ${nivel.combustibleInicial} · 🛡 máx ${nivel.radiacionMaxima} · ${nivel.fuentes.length} fuentes · ${nivel.nebulosas.length} nebulosas${nivel.portales.length ? ` · ${nivel.portales.length} portal(es)` : ''}</div>`;
  const fila = document.createElement('div');
  fila.className = 'fila-botones';
  fila.append(boton('EMPEZAR', alEmpezar, 'Empezar la misión'), boton('MENÚ', alMenu, 'Volver al menú'));
  el.appendChild(fila);
  return el;
}

/** RESULTADO. */
export function pantallaResultado(res: ResultadoPantalla, botones: BotonesResultado): HTMLElement {
  const el = panel('resultado');
  const rangoColor = { S: '#ffd23e', A: '#7fffd4', B: '#9fc4e8', C: '#ff8f7a' }[res.rango];
  el.innerHTML = `
    <h2 class="${res.gano ? 'exito' : 'fallo'}">${res.gano ? 'MISIÓN COMPLETADA' : 'MISIÓN FALLIDA'}</h2>
    <p>${res.motivo}</p>
    <div class="metricas">
      <div><span>Combustible ahorrado</span><strong>${(res.combustibleAhorrado * 100).toFixed(0)}%</strong></div>
      <div><span>Escudo restante</span><strong>${(res.escudoRestante * 100).toFixed(0)}%</strong></div>
      <div><span>Score</span><strong>${(res.score * 100).toFixed(0)}/100</strong></div>
    </div>
    <div class="rango" style="color:${rangoColor}">RANGO ${res.rango}</div>`;
  const fila = document.createElement('div');
  fila.className = 'fila-botones';
  fila.append(boton('REINTENTAR', botones.onReintentar, 'Reintentar el nivel'));
  if (botones.onSiguiente) fila.append(boton('SIGUIENTE ▸', botones.onSiguiente, 'Siguiente nivel'));
  fila.append(boton('MENÚ', botones.onMenu, 'Volver al menú'));
  el.appendChild(fila);
  return el;
}

/** Panel lateral del LABORATORIO (se muestra junto al canvas). */
export function panelLaboratorio(
  presets: PresetLab[],
  presetActual: string,
  intensidad: number,
  alElegir: (id: string) => void,
  alIntensidad: (valor: number) => void,
  alSalir: () => void,
): HTMLElement {
  const el = document.createElement('div');
  el.id = 'panel-lab';
  const lista = presets
    .map(
      (p) =>
        `<button class="preset ${p.id === presetActual ? 'activo' : ''}" data-id="${p.id}"><strong>${p.nombre}</strong><br><span>${p.descripcion}</span></button>`,
    )
    .join('');
  el.innerHTML = `
    <h3>LABORATORIO</h3>
    <p>Explora f(x, y) sin presión: sin combustible ni radiación.</p>
    <div class="presets">${lista}</div>
    <label>Intensidad del campo: <output id="lab-int-out">${intensidad.toFixed(1)}×</output></label>
    <input id="lab-int" type="range" min="0.1" max="3" step="0.1" value="${intensidad}" aria-label="Intensidad del campo" />
    <button id="lab-salir" aria-label="Salir del laboratorio">SALIR</button>`;
  el.querySelectorAll<HTMLButtonElement>('.preset').forEach((b) =>
    b.addEventListener('click', () => alElegir(b.dataset.id!)),
  );
  const slider = el.querySelector<HTMLInputElement>('#lab-int')!;
  slider.addEventListener('input', () => {
    el.querySelector('#lab-int-out')!.textContent = `${Number(slider.value).toFixed(1)}×`;
    alIntensidad(Number(slider.value));
  });
  el.querySelector('#lab-salir')!.addEventListener('click', alSalir);
  return el;
}

export { PRESETS_LAB };
