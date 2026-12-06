/**
 * Bootstrap v2: orquesta la máquina de estados, los motores gráficos
 * (estrellas, curvas de nivel, partículas, cámara, audio) y las
 * pantallas con fundido. La física sigue en application con paso
 * fijo; domain/calculus no se toca.
 */
import { ejecutar } from '../application/bucle.js';
import { crearEstado, type EstadoJuego, type Nivel } from '../application/estado.js';
import { transicion, muestraMundo, type FaseJuego } from '../application/fases.js';
import { costoPrevisto, iniciarRuta, integrando, modeloDeNivel } from '../application/ruta.js';
import { advertenciaRuta } from '../application/reglas.js';
import { gradiente } from '../domain/calculus/derivadas.js';
import { muestrearMalla } from '../domain/calculus/campo.js';
import type { CampoEscalar, Punto } from '../domain/calculus/tipos.js';
import { listarNiveles, cargarNivel } from '../infrastructure/niveles.js';
import { guardarRecord, leerPreferencia, guardarPreferencia, marcarSuperado } from '../infrastructure/records.js';
import { fuentesConIntensidad, PRESETS_LAB } from '../infrastructure/laboratorio.js';
import { campoDeNivel, crearMapaCalor } from './mapaCalor.js';
import { crearCurvasNivel } from './curvasNivel.js';
import { crearEstrellas } from './estrellas.js';
import { crearParticulas } from './particulas.js';
import { crearCamara } from './camara.js';
import { crearAudio } from './audio.js';

/** Audio singleton: funciona también desde el menú (sin partida). */
const AUDIO = crearAudio();
import { crearRutaEditor } from './rutaEditor.js';
import { dibujarRocas } from './rocas.js';
import { crearVisor3D } from './visor3d.js';
import { crearHud, telemetriaDe } from './hud.js';
import {
  aparecer,
  desaparecer,
  pantallaBriefing,
  pantallaComoJugar,
  pantallaMenu,
  pantallaResultado,
  panelLaboratorio,
} from './pantalla.js';
import '../estilos.css';

const app = document.querySelector<HTMLElement>('#app')!;

/** Nivel sintético del laboratorio (sin condiciones de derrota). */
function nivelLaboratorio(presetId: string, intensidad: number): Nivel {
  const preset = PRESETS_LAB.find((p) => p.id === presetId) ?? PRESETS_LAB[0];
  return {
    id: 'lab',
    nombre: `Laboratorio: ${preset.nombre}`,
    ancho: 1280,
    alto: 720,
    inicio: { x: 120, y: 360 },
    salida: { x: 1160, y: 360, radio: 60 },
    fuentes: fuentesConIntensidad(preset, intensidad),
    nebulosas: [],
    portales: [],
    radioAgujero: 24,
    combustibleInicial: 9999,
    radiacionMaxima: 9999,
    radioEscudo: 30,
    objetivoFrase: 'Explora el campo f(x, y) libremente: WASD para moverte',
    concepto: preset.descripcion,
    notas: '',
    pesosRango: { combustible: 0.6, escudo: 0.4 },
    umbralesRango: { S: 0.75, A: 0.55, B: 0.35 },
    costo: { k: 0.02, c: 0.3, maxGradiente: 0.2 },
    escalaDosis: 7e-4,
    rocas: [],
    maxNodosControl: 6,
  };
}

interface Controlador {
  fase: FaseJuego;
  estado: EstadoJuego | null;
  nivel: Nivel;
  indiceNivel: number;
  campo: CampoEscalar;
  mapa: ReturnType<typeof crearMapaCalor>;
  curvas: ReturnType<typeof crearCurvasNivel>;
  estrellas: ReturnType<typeof crearEstrellas>;
  particulas: ReturnType<typeof crearParticulas>;
  camara: ReturnType<typeof crearCamara>;
  editor: ReturnType<typeof crearRutaEditor>;
  visor: ReturnType<typeof crearVisor3D>;
  hud: ReturnType<typeof crearHud>;
  teclado: Set<string>;
  mouse: { x: number; y: number };
  rutaDibujada: Punto[] | null;
  labPreset: string;
  labIntensidad: number;
  frameAnterior: number;
  acumulador: { restante: number };
  relojTelemetria: number;
}

const reducirEfectos = (): boolean => leerPreferencia('reducir-efectos', '0') === '1';

let C: Controlador | null = null;

const canvas = document.createElement('canvas');
canvas.id = 'juego';
const ctx = canvas.getContext('2d')!;

const wrap = document.createElement('div');
wrap.id = 'lienzo-wrap';
wrap.appendChild(canvas);

const overlay = document.createElement('div');
overlay.id = 'overlay-fases';
wrap.appendChild(overlay);

const lateral = document.createElement('aside');
lateral.id = 'panel-lateral';

const barra = document.createElement('header');
barra.id = 'barra-superior';

app.append(barra, wrap, lateral);

// ---------------------------------------------------------------- UI helpers

function reconstruirLienzo(nivel: Nivel): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = nivel.ancho * dpr;
  canvas.height = nivel.alto * dpr;
  canvas.style.aspectRatio = `${nivel.ancho} / ${nivel.alto}`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function ocultarOverlay(): void {
  // Elimina el panel actual con fundido, sin tocar los demás hijos
  // (p. ej. el panel de vuelo recién creado).
  const actual = overlay.firstElementChild as HTMLElement | null;
  if (actual) desaparecer(actual);
}

function pantallaCompleta(el: HTMLElement): void {
  const previo = app.querySelector(':scope > .pantalla') as HTMLElement | null;
  if (previo) previo.remove();
  app.appendChild(el);
  requestAnimationFrame(() => aparecer(el));
}

function cerrarPantallaCompleta(): void {
  app.querySelectorAll(':scope > .pantalla').forEach((el) => el.remove());
}

// ---------------------------------------------------------------- Fases

let faseActual: FaseJuego = 'menu';

function irMenu(): void {
  if (C) C.visor.dispose();
  AUDIO.alCambiarFase('menu', false); // silencia todo al salir
  cerrarPantallaCompleta();
  ocultarOverlay();
  lateral.innerHTML = '';
  barra.innerHTML = '';
  wrap.style.visibility = 'hidden';
  const el = pantallaMenu(
    (i) => irBriefing(i),
    () => irComoJugar(),
    () => irLaboratorio(),
    () => {
      AUDIO.alternarMudo();
      actualizarBotonMute();
    },
  );
  pantallaCompleta(el);
  faseActual = 'menu';
}

function irComoJugar(): void {
  const el = pantallaComoJugar(() => irMenu());
  pantallaCompleta(el);
}

function irBriefing(indice: number): void {
  const nivel = cargarNivel(indice);
  const el = pantallaBriefing(
    nivel,
    () => irPlanificacion(nivel, indice),
    () => irMenu(),
  );
  pantallaCompleta(el);
}

function irPlanificacion(nivel: Nivel, indice: number): void {
  cerrarPantallaCompleta();
  const estado = crearEstado(nivel, indice);
  const campo = campoDeNivel(nivel);
  const mapa = crearMapaCalor(nivel);
  mapa.actualizar(nivel);
  const curvas = crearCurvasNivel(mapaMalla(mapa, nivel), nivel.ancho, nivel.alto);

  const visor = crearVisor3D();
  const hud = crearHud();
  lateral.innerHTML = '';
  lateral.append(hud.root, visor.dom);

  C = {
    fase: 'planificacion',
    estado,
    nivel,
    indiceNivel: indice,
    campo,
    mapa,
    curvas,
    estrellas: crearEstrellas(indice * 1000 + 7, reducirEfectos),
    particulas: crearParticulas(reducirEfectos),
    camara: crearCamara(reducirEfectos),
    editor: crearRutaEditor(
      nivel.inicio,
      { x: nivel.salida.x, y: nivel.salida.y },
      (puntos) => {
        C!.rutaDibujada = puntos.length >= 2 ? puntos : null;
        if (C!.estado?.tutorial && !C!.estado.tutorial.omitido && C!.estado.tutorial.paso === 0) {
          C!.estado.tutorial.paso = 1;
        }
      },
      nivel.maxNodosControl,
    ),
    visor,
    hud,
    teclado: C?.teclado ?? new Set<string>(),
    mouse: { x: 0.5, y: 0.5 },
    rutaDibujada: null,
    labPreset: C?.labPreset ?? 'pozo-doble',
    labIntensidad: 1,
    frameAnterior: performance.now(),
    acumulador: { restante: 0 },
    relojTelemetria: 0,
  };
  C.estado!.tutorial = { paso: indice === 0 && leerPreferencia('tutorial-visto', '0') === '0' ? 0 : 3, omitido: false };
  reconstruirLienzo(nivel);
  wrap.style.visibility = 'visible';
  construirBarraSuperior(nivel);
  mostrarPanelPlanificacion();
  faseActual = 'planificacion';
}

/** Extrae la Malla del mapa de calor (recalculada) para las curvas. */
function mapaMalla(mapa: ReturnType<typeof crearMapaCalor>, nivel: Nivel) {
  return muestrearMalla(mapa.campo, 0, 0, nivel.ancho, nivel.alto, 16);
}

function construirBarraSuperior(nivel: Nivel): void {
  barra.innerHTML = `
    <div class="objetivo-texto">🎯 ${nivel.objetivoFrase}</div>
    <div class="barra-botones">
      <button id="btn-efectos" aria-label="Reducir efectos visuales">✨</button>
      <button id="btn-mute" aria-label="Silenciar audio">🔊</button>
      <button id="btn-menu" aria-label="Volver al menú">MENÚ</button>
    </div>`;
  barra.querySelector('#btn-efectos')!.addEventListener('click', () => {
    const nuevo = leerPreferencia('reducir-efectos', '0') === '1' ? '0' : '1';
    guardarPreferencia('reducir-efectos', nuevo);
    (barra.querySelector('#btn-efectos') as HTMLElement).style.opacity = nuevo === '1' ? '0.4' : '1';
  });
  barra.querySelector('#btn-mute')!.addEventListener('click', () => {
    AUDIO.alternarMudo();
    actualizarBotonMute();
  });
  barra.querySelector('#btn-menu')!.addEventListener('click', () => irMenu());
  actualizarBotonMute();
}

function actualizarBotonMute(): void {
  const texto = AUDIO.estaMudo() ? '🔇' : '🔊';
  document.querySelectorAll('#btn-mute').forEach((b) => (b.textContent = texto));
}

function mostrarPanelPlanificacion(): void {
  const el = document.createElement('div');
  el.className = 'panel-acciones planificacion-ui';
  el.innerHTML = `
    <div class="modo-ruta">
      <label><input type="radio" name="modo-ruta" value="nodos" checked> nodos (Bézier)</label>
      <label><input type="radio" name="modo-ruta" value="trazo"> trazo libre</label>
    </div>
    <button id="btn-limpiar" aria-label="Limpiar la ruta">LIMPIAR</button>
    <button id="btn-lanzar" class="principal" aria-label="Lanzar la sonda por la ruta">🚀 LANZAR</button>
    <div id="aviso-lanzar" class="aviso-lanzar" hidden></div>`;
  el.querySelectorAll<HTMLInputElement>('input[name=modo-ruta]').forEach((r) => {
    r.addEventListener('change', () => C!.editor.setModo(r.value as 'nodos' | 'trazo'));
  });
  el.querySelector('#btn-limpiar')!.addEventListener('click', () => {
    C!.editor.limpiar();
    C!.rutaDibujada = null;
  });
  el.querySelector('#btn-lanzar')!.addEventListener('click', lanzar);
  overlay.innerHTML = '';
  overlay.appendChild(el);
  requestAnimationFrame(() => aparecer(el));

  // Tutorial del nivel 1.
  if (C?.estado?.tutorial && C.estado.tutorial.paso < 3) {
    const tut = document.createElement('div');
    tut.id = 'tutorial';
    tut.innerHTML = `
      <div class="paso" data-paso="1">① Arrastra los nodos blancos para curvar la ruta</div>
      <div class="paso" data-paso="2">② Mira el costo: verde barato, rojo caro (integral de línea)</div>
      <div class="paso" data-paso="3">③ Pulsa 🚀 LANZAR cuando el costo te convenza</div>
      <button id="tut-omitir" aria-label="Omitir el tutorial">Omitir</button>`;
    overlay.appendChild(tut);
    tut.querySelector('#tut-omitir')!.addEventListener('click', () => {
      C!.estado!.tutorial = { paso: 3, omitido: true };
      guardarPreferencia('tutorial-visto', '1');
      tut.remove();
    });
  }
}

function lanzar(): void {
  if (!C || !C.estado || faseActual !== 'planificacion') return;
  if (!C.rutaDibujada || C.rutaDibujada.length < 2) return;
  C.estado.rutaDibujada = C.rutaDibujada;
  C.estado.ruta = iniciarRuta(C.rutaDibujada, C.estado.nave.pos);
  C.estado.fase = transicion(C.estado.fase, 'LANZAR');
  faseActual = 'vuelo';
  AUDIO.clickUI();
  ocultarOverlay();
  mostrarBotonesVuelo();
  if (C.estado.tutorial.paso < 3) {
    C.estado.tutorial = { paso: 3, omitido: true };
    guardarPreferencia('tutorial-visto', '1');
  }
  guardarPreferencia('tutorial-visto', '1');
}

function mostrarBotonesVuelo(): void {
  const el = document.createElement('div');
  el.className = 'panel-acciones vuelo-ui';
  el.innerHTML = `
    <button id="btn-pausa" aria-label="Pausar o reanudar">⏸ PAUSA</button>
    <button id="btn-abortar" aria-label="Cancelar la ruta y tomar control manual">✋ CONTROL MANUAL</button>`;
  el.querySelector('#btn-pausa')!.addEventListener('click', alternarPausa);
  el.querySelector('#btn-abortar')!.addEventListener('click', abortarRuta);
  overlay.innerHTML = '';
  overlay.appendChild(el);
  requestAnimationFrame(() => aparecer(el));
}

function alternarPausa(): void {
  if (!C?.estado || faseActual !== 'vuelo') return;
  C.estado.pausado = !C.estado.pausado;
  const b = overlay.querySelector('#btn-pausa');
  if (b) b.textContent = C.estado.pausado ? '▶ REANUDAR' : '⏸ PAUSA';
}

function abortarRuta(): void {
  if (!C?.estado) return;
  C.estado.ruta = null;
  AUDIO.clickUI();
}

function irLaboratorio(): void {
  cerrarPantallaCompleta();
  const teclado = C?.teclado ?? new Set<string>();
  const intensidad = C?.labIntensidad ?? 1;
  const preset = C?.labPreset ?? PRESETS_LAB[0].id;
  const nivel = nivelLaboratorio(preset, intensidad);
  const estado = crearEstado(nivel, -1);
  estado.fase = 'laboratorio';
  const campo = campoDeNivel(nivel);
  const mapa = crearMapaCalor(nivel);
  mapa.actualizar(nivel);
  const visor = crearVisor3D();
  const hud = crearHud();
  lateral.innerHTML = '';
  lateral.append(hud.root, visor.dom);
  lateral.appendChild(
    panelLaboratorio(
      PRESETS_LAB,
      preset,
      intensidad,
      (id) => {
        C!.labPreset = id;
        irLaboratorio();
      },
      (valor) => {
        C!.labIntensidad = valor;
        nivel.fuentes = fuentesConIntensidad(PRESET_LAB(preset), valor);
        C!.campo = campoDeNivel(nivel);
        C!.mapa = crearMapaCalor(nivel);
        C!.mapa.actualizar(nivel);
        C!.curvas = crearCurvasNivel(mapaMalla(C!.mapa, nivel), nivel.ancho, nivel.alto);
      },
      () => irMenu(),
    ),
  );

  C = {
    fase: 'laboratorio',
    estado,
    nivel,
    indiceNivel: -1,
    campo,
    mapa,
    curvas: crearCurvasNivel(mapaMalla(mapa, nivel), nivel.ancho, nivel.alto),
    estrellas: crearEstrellas(4242, reducirEfectos),
    particulas: crearParticulas(reducirEfectos),
    camara: crearCamara(reducirEfectos),
    editor: crearRutaEditor(nivel.inicio, { x: nivel.salida.x, y: nivel.salida.y }, () => {}),
    visor,
    hud,
    teclado,
    mouse: { x: 0.5, y: 0.5 },
    rutaDibujada: null,
    labPreset: preset,
    labIntensidad: intensidad,
    frameAnterior: performance.now(),
    acumulador: { restante: 0 },
    relojTelemetria: 0,
  };
  reconstruirLienzo(nivel);
  wrap.style.visibility = 'visible';
  barra.innerHTML = `<div class="objetivo-texto">🧪 ${nivel.objetivoFrase}</div>
    <div class="barra-botones"><button id="btn-menu" aria-label="Volver al menú">MENÚ</button></div>`;
  barra.querySelector('#btn-menu')!.addEventListener('click', () => irMenu());
  faseActual = 'laboratorio';
}

/** Busca un preset por id con fallback. */
function PRESET_LAB(id: string) {
  return PRESETS_LAB.find((p) => p.id === id) ?? PRESETS_LAB[0];
}

// ---------------------------------------------------------------- Entrada

window.addEventListener('keydown', (e) => {
  AUDIO.interaccion();
  C?.teclado.add(e.key.toLowerCase());
  if (e.key === ' ' && faseActual === 'vuelo') {
    e.preventDefault();
    alternarPausa();
  }
  if (e.key === 'Enter' && faseActual === 'planificacion') lanzar();
  if (e.key === 'Escape') {
    if (faseActual === 'vuelo') abortarRuta();
  }
});
window.addEventListener('keyup', (e) => C?.teclado.delete(e.key.toLowerCase()));
window.addEventListener('pointerdown', () => AUDIO.interaccion(), { once: false });

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  if (C) {
    C.mouse.x = (e.clientX - rect.left) / rect.width;
    C.mouse.y = (e.clientY - rect.top) / rect.height;
  }
  if (faseActual === 'planificacion' && C) {
    const p = aMundo(e);
    C.editor.pointerMove(p);
    // Actualiza el cursor según si el puntero está sobre la curva o un nodo.
    canvas.style.cursor = C.editor.cursorParaPunto(p);
  }
});
canvas.addEventListener('pointerdown', (e) => {
  if (faseActual === 'planificacion' && C) C.editor.pointerDown(aMundo(e));
});
window.addEventListener('pointerup', () => C?.editor.pointerUp());

function aMundo(e: PointerEvent): Punto {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * (C?.nivel.ancho ?? 1280),
    y: ((e.clientY - rect.top) / rect.height) * (C?.nivel.alto ?? 720),
  };
}

// ---------------------------------------------------------------- Render

/** Integrandos por punto (para colorear la ruta por consumo). */
function integrandosPorPunto(campo: CampoEscalar, puntos: Punto[]): number[] {
  const modelo = modeloDeNivel(C!.nivel);
  return puntos.map((p) => integrando(campo, p.x, p.y, modelo));
}

function terciles(valores: number[]): number[] {
  const orden = [...valores].sort((a, b) => a - b);
  return valores.map((v) => {
    // posición relativa de v en la distribución.
    let i = 0;
    while (i < orden.length - 1 && orden[i] < v) i++;
    return i / Math.max(1, orden.length - 1);
  });
}

function dibujarAgujero(ctx2: CanvasRenderingContext2D, f: { x: number; y: number; masa: number }, nivel: Nivel, t: number): void {
  const r = nivel.radioAgujero;
  // Halo.
  const halo = ctx2.createRadialGradient(f.x, f.y, r * 0.8, f.x, f.y, r * 3);
  halo.addColorStop(0, 'rgba(0,0,0,0.9)');
  halo.addColorStop(0.4, 'rgba(30,0,50,0.5)');
  halo.addColorStop(1, 'rgba(20,0,40,0)');
  ctx2.fillStyle = halo;
  ctx2.beginPath();
  ctx2.arc(f.x, f.y, r * 3, 0, Math.PI * 2);
  ctx2.fill();
  // Anillo de acreción con degradado cónico giratorio.
  ctx2.save();
  ctx2.translate(f.x, f.y);
  ctx2.rotate(t * 0.9);
  const tipo = ctx2 as CanvasRenderingContext2D & { createConicGradient?: (ang: number, x: number, y: number) => CanvasGradient };
  if (tipo.createConicGradient) {
    const conico = tipo.createConicGradient(0, 0, 0);
    conico.addColorStop(0, 'rgba(255,150,60,0.9)');
    conico.addColorStop(0.25, 'rgba(255,80,180,0.5)');
    conico.addColorStop(0.5, 'rgba(120,80,255,0.7)');
    conico.addColorStop(0.75, 'rgba(60,200,255,0.5)');
    conico.addColorStop(1, 'rgba(255,150,60,0.9)');
    ctx2.strokeStyle = conico;
  } else {
    ctx2.strokeStyle = 'rgba(255,140,80,0.8)';
  }
  ctx2.lineWidth = 5;
  ctx2.shadowBlur = 14;
  ctx2.shadowColor = 'rgba(255,120,60,0.8)';
  ctx2.beginPath();
  ctx2.arc(0, 0, r * 1.5, 0, Math.PI * 2);
  ctx2.stroke();
  ctx2.shadowBlur = 0;
  // Disco negro.
  ctx2.fillStyle = '#000';
  ctx2.beginPath();
  ctx2.arc(0, 0, r, 0, Math.PI * 2);
  ctx2.fill();
  ctx2.strokeStyle = 'rgba(255,200,120,0.95)';
  ctx2.lineWidth = 2;
  ctx2.stroke();
  ctx2.restore();
}

function dibujarNebulosa(ctx2: CanvasRenderingContext2D, nivel: Nivel): void {
  for (const neb of nivel.nebulosas) {
    // Varias manchas superpuestas para que se note claramente.
    const manchas = [
      [0, 0, 1],
      [0.5, 0.3, 0.7],
      [-0.4, -0.5, 0.8],
      [0.2, -0.6, 0.5],
    ] as const;
    for (const [dx, dy, escala] of manchas) {
      const cx = neb.x + dx * neb.sigma;
      const cy = neb.y + dy * neb.sigma;
      const radio = neb.sigma * 2.2 * escala;
      const grad = ctx2.createRadialGradient(cx, cy, 0, cx, cy, radio);
      grad.addColorStop(0, 'rgba(110,255,150,0.16)');
      grad.addColorStop(0.6, 'rgba(90,220,130,0.10)');
      grad.addColorStop(1, 'rgba(90,220,130,0)');
      ctx2.fillStyle = grad;
      ctx2.beginPath();
      ctx2.arc(cx, cy, radio, 0, Math.PI * 2);
      ctx2.fill();
    }
  }
}

function dibujarMundo(t: number, dt: number): void {
  if (!C || !C.estado || !muestraMundo(faseActual)) return;
  const nivel = C.nivel;
  const estado = C.estado;

  C.estrellas.dibujar(ctx, nivel.ancho, nivel.alto, C.mouse, t);
  const off = C.camara.offset();
  ctx.save();
  ctx.translate(off.x, off.y);

  ctx.drawImage(C.mapa.canvas, 0, 0, nivel.ancho, nivel.alto);
  C.curvas.dibujar(ctx, t);
  dibujarNebulosa(ctx, nivel);

  for (const f of nivel.fuentes) {
    if (f.tipo === 'agujero') dibujarAgujero(ctx, f, nivel, t);
  }

  // Rocas (asteroides): forma irregular, marrón/naranja oscuro.
  if (nivel.rocas.length > 0) {
    const enVuelo = faseActual === 'vuelo';
    const tSim = C.estado?.tiempoVuelo ?? 0;
    dibujarRocas(ctx, nivel.rocas, t, tSim, enVuelo);
  }

  // Zonas inestables.
  const radioInestable = nivel.radioAgujero * 3;
  for (const f of nivel.fuentes) {
    if (f.tipo !== 'agujero') continue;
    ctx.strokeStyle = 'rgba(255,150,60,0.5)';
    ctx.setLineDash([3, 7]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(f.x, f.y, radioInestable, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Fuentes magnéticas.
  for (const f of nivel.fuentes) {
    if (f.tipo !== 'magnetico') continue;
    ctx.strokeStyle = 'rgba(140,220,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(f.x, f.y - 14);
    ctx.lineTo(f.x + 14, f.y);
    ctx.lineTo(f.x, f.y + 14);
    ctx.lineTo(f.x - 14, f.y);
    ctx.closePath();
    ctx.stroke();
  }

  // Portales con pulso.
  for (const p of nivel.portales) {
    const pulso = 0.5 + 0.5 * Math.sin(t * 3);
    for (const [px, py] of [[p.x, p.y], [p.gemeloX, p.gemeloY]] as const) {
      ctx.strokeStyle = `rgba(200,120,255,${0.4 + 0.5 * pulso})`;
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2 + pulso * 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 22 + pulso * 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // A · ESTACIÓN y B · PORTAL.
  ctx.font = 'bold 15px "JetBrains Mono", monospace';
  ctx.fillStyle = '#7fffd4';
  ctx.textAlign = 'center';
  ctx.fillText('A · ESTACIÓN', nivel.inicio.x, nivel.inicio.y - 28);
  const s = nivel.salida;
  const pulsoB = 0.5 + 0.5 * Math.sin(t * 3);
  const grad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.radio);
  grad.addColorStop(0, `rgba(120,255,190,${0.5 + 0.4 * pulsoB})`);
  grad.addColorStop(1, 'rgba(120,255,190,0.05)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(s.x, s.y, s.radio, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7fffd4';
  ctx.lineWidth = 2 + pulsoB * 2;
  ctx.stroke();
  ctx.fillStyle = '#7fffd4';
  ctx.fillText('B · PORTAL', s.x, s.y - s.radio - 14);

  // Ruta: editor en planificación, activa en vuelo.
  if (faseActual === 'planificacion') {
    const puntos = C.editor.polilinea();
    if (puntos.length >= 2) {
      const val = integrandosPorPunto(C.campo, puntos);
      const tt = terciles(val);
      C.editor.dibujar(ctx, t, tt);
    } else {
      C.editor.dibujar(ctx, t);
    }
  } else if (estado.ruta) {
    ctx.strokeStyle = 'rgba(255,230,120,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    const { puntos, objetivo } = estado.ruta;
    ctx.moveTo(puntos[0].x, puntos[0].y);
    for (const p of puntos) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    // Parte recorrida atenuada.
    ctx.strokeStyle = 'rgba(255,230,120,0.2)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(puntos[0].x, puntos[0].y);
    for (let i = 0; i <= Math.min(objetivo, puntos.length - 1); i++) ctx.lineTo(puntos[i].x, puntos[i].y);
    ctx.stroke();
  }

  // Nave: orientada a la velocidad, con brillo y estela.
  const { pos, vel } = estado.nave;
  const v = Math.hypot(vel.x, vel.y);
  if (faseActual === 'vuelo' || faseActual === 'laboratorio') {
    if (v > 30) C.particulas.estela(pos.x, pos.y, vel.x, vel.y, v);
  }
  const ang = Math.atan2(vel.y, vel.x);
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.rotate(ang);
  ctx.shadowBlur = 12;
  ctx.shadowColor = 'rgba(180,220,255,0.9)';
  ctx.fillStyle = '#eef4ff';
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-8, -7);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();

  // Radar del gradiente.
  dibujarRadarLocal(pos);

  // Partículas aditivas.
  C.particulas.actualizarYdibujar(ctx, dt);

  ctx.restore();

  // Flecha guía hacia B si está lejos.
  const distB = Math.hypot(pos.x - s.x, pos.y - s.y);
  if (distB > 300) {
    const ang2 = Math.atan2(s.y - pos.y, s.x - pos.x);
    const cx = nivel.ancho / 2;
    const cy = nivel.alto / 2;
    const radio = Math.min(cx, cy) - 30;
    const ax = cx + Math.cos(ang2) * radio;
    const ay = cy + Math.sin(ang2) * radio;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang2);
    ctx.fillStyle = `rgba(127,255,212,${0.4 + 0.4 * Math.sin(t * 4)})`;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function dibujarRadarLocal(pos: Punto): void {
  if (!C) return;
  const g = gradiente(C.campo, pos.x, pos.y, 1);
  const flecha = (vx: number, vy: number, trazo: string): void => {
    const len = Math.hypot(vx, vy);
    if (len < 1e-6) return;
    const tt = Math.log10(1 + len * 400) / Math.log10(1 + 1e5);
    const L = Math.min(90, tt * 90);
    const ux = vx / len;
    const uy = vy / len;
    const x2 = pos.x + ux * L;
    const y2 = pos.y + uy * L;
    ctx.strokeStyle = trazo;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const ang = Math.atan2(uy, ux);
    ctx.fillStyle = trazo;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 8 * Math.cos(ang - 0.4), y2 - 8 * Math.sin(ang - 0.4));
    ctx.lineTo(x2 - 8 * Math.cos(ang + 0.4), y2 - 8 * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fill();
  };
  flecha(g.gx, 0, 'rgba(255,80,80,0.95)');
  flecha(0, g.gy, 'rgba(80,140,255,0.95)');
  flecha(-g.gx, -g.gy, 'rgba(255,255,255,0.95)');
}

// ---------------------------------------------------------------- Alertas

function alertaActiva(): string | null {
  if (!C?.estado || faseActual !== 'vuelo') return null;
  const e = C.estado;
  const nivel = e.nivel;
  // Ruta cruza horizonte.
  if (e.ruta) {
    for (const p of e.ruta.puntos) {
      for (const f of nivel.fuentes) {
        if (f.tipo !== 'agujero') continue;
        if (Math.hypot(p.x - f.x, p.y - f.y) < nivel.radioAgujero) return '⚠ La ruta cruza un horizonte de sucesos';
      }
    }
  }
  if (e.combustible < nivel.combustibleInicial * 0.15) return '⚠ Combustible insuficiente';
  if (e.radiacionAcumulada > nivel.radiacionMaxima * 0.8) return '⚠ Radiación crítica';
  if (e.enZonaInestable) return '⚠ Límite divergente: zona inestable';
  return null;
}

function lanzarAdvertencia(): void {
  if (!C || !C.rutaDibujada) return;
  const nivel = C.nivel;
  const costo = costoPrevisto(C.campo, C.rutaDibujada, modeloDeNivel(C.nivel));
  const btn = overlay.querySelector('#btn-lanzar') as HTMLElement | null;
  const aviso = overlay.querySelector('#aviso-lanzar') as HTMLElement | null;
  if (!btn || !aviso) return;
  let problema: string | null = null;
  if (costo && C.estado && costo.simpson > C.estado.combustible) {
    problema = 'El costo de la ruta supera tu combustible';
  }
  // Colisión con rocas y horizontes (usando advertenciaRuta que maneja ambas).
  if (!problema) {
    problema = advertenciaRuta(C.rutaDibujada, nivel);
  }
  btn.classList.toggle('advertencia', !!problema);
  aviso.hidden = !problema;
  aviso.textContent = problema ?? '';
}

// ---------------------------------------------------------------- Frame

function frame(tms: number): void {
  const t = tms / 1000;
  const dt = Math.min(0.1, (tms - (C?.frameAnterior ?? tms)) / 1000);
  if (C) C.frameAnterior = tms;

  if (C?.estado && (faseActual === 'vuelo' || faseActual === 'laboratorio')) {
    // Empuje manual cuando no hay ruta.
    if (!C.estado.ruta) {
      let x = 0;
      let y = 0;
      if (C.teclado.has('a') || C.teclado.has('arrowleft')) x -= 1;
      if (C.teclado.has('d') || C.teclado.has('arrowright')) x += 1;
      if (C.teclado.has('w') || C.teclado.has('arrowup')) y -= 1;
      if (C.teclado.has('s') || C.teclado.has('arrowdown')) y += 1;
      const m = Math.hypot(x, y) || 1;
      C.estado.empuje = { x: x / m, y: y / m };
    }
    ejecutar(C.estado, dt, C.acumulador);

    // Audio ligado a la velocidad y la zona.
    const v = Math.hypot(C.estado.nave.vel.x, C.estado.nave.vel.y);
    AUDIO.motor(v);
    AUDIO.alarma(C.estado.enZonaInestable);
    AUDIO.alCambiarFase(faseActual, C.estado.pausado);
    C.camara.actualizar(C.estado, dt);

    // ¿Resultado?
    if (faseActual === 'vuelo' && C.estado.fase === 'resultado' && C.estado.resultado) {
      finalizar(C.estado);
    }
  }

  dibujarMundo(t, dt);

  // Telemetría y HUD a 10 Hz.
  if (C?.estado && muestraMundo(faseActual)) {
    C.relojTelemetria += dt;
    if (C.relojTelemetria >= 0.1) {
      C.relojTelemetria = 0;
      C.hud.actualizar(C.estado, telemetriaDe(C.estado, C.campo), alertaActiva());
      C.visor.actualizar(C.estado);
      if (faseActual === 'planificacion') lanzarAdvertencia();
      actualizarTutorial();
    }
  }
  requestAnimationFrame(frame);
}

function actualizarTutorial(): void {
  if (!C?.estado?.tutorial || C.estado.tutorial.paso >= 3) return;
  const tut = overlay.querySelector('#tutorial');
  if (!tut) return;
  // Paso 2: el costo ya se mostró (hay ruta con puntos).
  if (C.estado.tutorial.paso === 1 && C.rutaDibujada) C.estado.tutorial.paso = 2;
  for (let i = 1; i <= 3; i++) {
    const el = tut.querySelector(`[data-paso="${i}"]`) as HTMLElement | null;
    if (el) el.classList.toggle('activo', C.estado!.tutorial.paso >= i);
  }
}

function finalizar(estado: EstadoJuego): void {
  if (!C) return;
  faseActual = 'resultado';
  AUDIO.alCambiarFase('resultado', false); // detiene motor, alarma, intervalos
  const res = estado.resultado!;
  const pos = estado.nave.pos;
  if (res.gano) {
    AUDIO.ganar();
    C.particulas.llegadaPortal(pos.x, pos.y);
  } else {
    AUDIO.explotar();
    C.particulas.explosión(pos.x, pos.y);
  }
  if (res.gano) {
    marcarSuperado(estado.nivel.id);
    guardarRecord(estado.nivel, Math.max(0, estado.combustible), estado.radiacionAcumulada, res.rango);
  }
  const niveles = listarNiveles();
  const haySiguiente = estado.indiceNivel + 1 < niveles.length;
  window.setTimeout(() => {
    const el = pantallaResultado(res, {
      onReintentar: () => irPlanificacion(estado.nivel, estado.indiceNivel),
      onSiguiente: haySiguiente ? () => irBriefing(estado.indiceNivel + 1) : null,
      onMenu: () => irMenu(),
    });
    ocultarOverlay();
    pantallaCompleta(el);
  }, res.gano ? 400 : 900);
}

requestAnimationFrame(frame);
irMenu();
