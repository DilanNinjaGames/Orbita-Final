/**
 * Bootstrap de la presentación: selecciona nivel, ejecuta el bucle de
 * application con paso fijo, y dibuja mapa de calor + mundo + radar.
 */
import { ejecutar } from '../application/bucle.js';
import { crearEstado, type Nivel } from '../application/estado.js';
import { iniciarRuta, costoPrevisto } from '../application/ruta.js';
import { listarNiveles } from '../infrastructure/niveles.js';
import { guardarRecord, leerRecord } from '../infrastructure/records.js';
import { campoDeNivel, crearMapaCalor } from './mapaCalor.js';
import { crearEntrada } from './entrada.js';
import { dibujarRadar } from './radar.js';
import { crearHud } from './hud.js';
import { crearVisor3D } from './visor3d.js';
import { crearExplicacion } from './explicacion.js';
import type { Punto } from '../domain/calculus/tipos.js';
import '../estilos.css';

const app = document.querySelector<HTMLElement>('#app')!;

function pantallaSeleccion(alElegir: (nivel: Nivel) => void): void {
  app.innerHTML = `<h1>Órbita Final</h1>
    <p class="sub">Escapa del sector: agujeros negros, nebulosas tóxicas y campos magnéticos.
    <br>WASD/flechas para empuje · dibuja la ruta con el mouse · Enter la ejecuta · Esc la cancela · R reinicia · E modo explicación</p>
    <div id="menu-niveles"></div>`;
  const cont = app.querySelector('#menu-niveles')!;
  for (const nivel of listarNiveles()) {
    const btn = document.createElement('button');
    btn.className = 'nivel';
    const record = leerRecord(nivel.id);
    const textoRecord = record
      ? `🏆 récord: ${record.combustibleRestante.toFixed(1)} combustible restante`
      : 'sin récord aún';
    btn.innerHTML = `<strong>${nivel.nombre}</strong><br>
      <span>${nivel.fuentes.length} fuentes · ${nivel.nebulosas.length} nebulosas · ${nivel.portales.length} portales</span><br>
      <span class="record">${textoRecord}</span>`;
    btn.onclick = () => alElegir(nivel);
    cont.appendChild(btn);
  }
}

function jugar(nivel: Nivel): void {
  const estado = crearEstado(nivel);
  const campo = campoDeNivel(nivel);
  const mapa = crearMapaCalor(nivel);

  app.innerHTML = '';
  const lienzo = document.createElement('canvas');
  lienzo.id = 'juego';
  lienzo.width = nivel.ancho;
  lienzo.height = nivel.alto;
  const ctx = lienzo.getContext('2d')!;
  const contenedor = document.createElement('div');
  contenedor.id = 'contenedor-juego';
  contenedor.appendChild(lienzo);

  const hud = crearHud();
  const visor = crearVisor3D();
  const explicacion = crearExplicacion();
  const panelDerecho = document.createElement('div');
  panelDerecho.id = 'panel-derecho';
  panelDerecho.append(hud.root, visor.dom, explicacion.root);
  app.append(contenedor, panelDerecho);

  let dibujoActual: Punto[] | null = null;
  const entrada = crearEntrada(lienzo, estado, (puntos) => {
    dibujoActual = puntos;
    estado.rutaDibujada = puntos && puntos.length >= 2 ? puntos : null;
  });

  const acumulador = { restante: 0 };
  let ultimoT = performance.now();
  let recordGuardado = false;

  const overlay = document.createElement('div');
  overlay.id = 'fin';
  overlay.hidden = true;
  contenedor.appendChild(overlay);

  function dibujarMundo(): void {
    ctx.drawImage(mapa.canvas, 0, 0);

    // Nebulosas (círculos translúcidos).
    for (const neb of nivel.nebulosas) {
      const grad = ctx.createRadialGradient(neb.x, neb.y, 0, neb.x, neb.y, neb.sigma * 2.5);
      grad.addColorStop(0, 'rgba(120,255,140,0.22)');
      grad.addColorStop(1, 'rgba(120,255,140,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(neb.x, neb.y, neb.sigma * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Agujeros negros.
    for (const f of nivel.fuentes) {
      if (f.tipo !== 'agujero') continue;
      const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, nivel.radioAgujero * 2.2);
      grad.addColorStop(0, '#000');
      grad.addColorStop(0.55, '#100020');
      grad.addColorStop(1, 'rgba(20,0,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(f.x, f.y, nivel.radioAgujero * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fuentes magnéticas (rombos).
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

    // Zonas inestables (anillo punteado naranja): dentro, 1/(d²)
    // diverge y el escudo sufre daño.
    const radioInestable = nivel.radioAgujero * 3;
    for (const f of nivel.fuentes) {
      if (f.tipo !== 'agujero') continue;
      ctx.strokeStyle = 'rgba(255,150,60,0.55)';
      ctx.setLineDash([3, 7]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(f.x, f.y, radioInestable, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Portales.
    for (const p of nivel.portales) {
      for (const [px, py] of [
        [p.x, p.y],
        [p.gemeloX, p.gemeloY],
      ]) {
        ctx.strokeStyle = 'rgba(200,120,255,0.9)';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(px, py, 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Salida.
    const s = nivel.salida;
    const grad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.radio);
    grad.addColorStop(0, 'rgba(120,255,190,0.9)');
    grad.addColorStop(1, 'rgba(120,255,190,0.1)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radio, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7fffd4';
    ctx.stroke();

    // Ruta dibujada (preview).
    if (dibujoActual && !estado.ruta && estado.fase === 'jugando') {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dibujoActual[0].x, dibujoActual[0].y);
      for (const p of dibujoActual) ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Ruta en ejecución.
    if (estado.ruta) {
      ctx.strokeStyle = 'rgba(255,230,120,0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const { puntos, objetivo } = estado.ruta;
      ctx.moveTo(puntos[Math.max(0, objetivo - 40)].x, puntos[Math.max(0, objetivo - 40)].y);
      for (let i = Math.max(0, objetivo - 40); i < puntos.length; i++) ctx.lineTo(puntos[i].x, puntos[i].y);
      ctx.stroke();
    }

    // Nave: triángulo orientado a la velocidad.
    const { pos, vel } = estado.nave;
    const ang = Math.atan2(vel.y, vel.x);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(ang);
    ctx.fillStyle = '#eee';
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Radar (gradiente y −∇f sobre la nave).
    dibujarRadar(ctx, campo, pos);

    // Texto de instrucción de ruta.
    if (dibujoActual && !estado.ruta && estado.fase === 'jugando') {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = '14px system-ui';
      const costo = costoPrevisto(campo, dibujoActual);
      ctx.fillText(
        `Enter: ejecutar ruta (costo ≈ ${costo ? costo.simpson.toFixed(2) : '?'} de combustible)`,
        20,
        nivel.alto - 20,
      );
    }
  }

  function frame(t: number): void {
    const dtReal = Math.min(0.1, (t - ultimoT) / 1000);
    ultimoT = t;

    // Entrada.
    if (estado.fase === 'jugando') {
      if (entrada.senales.reiniciar) {
        entrada.senales.reiniciar = false;
        jugar(nivel);
        return;
      }
      if (entrada.senales.ejecutarRuta) {
        entrada.senales.ejecutarRuta = false;
        if (estado.rutaDibujada) {
          estado.ruta = iniciarRuta(estado.rutaDibujada, estado.nave.pos);
          dibujoActual = null;
        }
      }
      if (entrada.senales.cancelarRuta) {
        entrada.senales.cancelarRuta = false;
        estado.ruta = null;
      }
      if (!estado.ruta) estado.empuje = entrada.empujeActual();
    } else if (entrada.senales.reiniciar) {
      entrada.senales.reiniciar = false;
      jugar(nivel);
      return;
    }
    if (entrada.senales.explicacion) {
      entrada.senales.explicacion = false;
      explicacion.alternar();
    }
    entrada.senales.ejecutarRuta = false;
    entrada.senales.cancelarRuta = false;

    // Bucle de simulación con paso fijo.
    if (estado.fase === 'jugando') ejecutar(estado, dtReal, acumulador);

    // Render.
    dibujarMundo();
    const costo = estado.rutaDibujada && !estado.ruta ? costoPrevisto(campo, estado.rutaDibujada) : null;
    hud.actualizar(estado, costo);
    visor.actualizar(estado);
    explicacion.actualizar(estado);

    // Fin de partida.
    if (estado.fase !== 'jugando' && overlay.hidden) {
      overlay.hidden = false;
      const gano = estado.fase === 'ganado';
      if (gano && !recordGuardado) {
        recordGuardado = true;
        guardarRecord(nivel, estado.combustible, estado.radiacionAcumulada);
      }
      overlay.innerHTML = `
        <h2>${gano ? '¡Escapaste! 🏆' : 'Fin de la partida'}</h2>
        <p>${estado.motivo ?? ''}</p>
        <p>Combustible restante: ${estado.combustible.toFixed(1)} · Radiación: ${estado.radiacionAcumulada.toFixed(2)}</p>
        <div>
          <button id="btn-reintentar">Reintentar (R)</button>
          <button id="btn-menu">Menú</button>
        </div>`;
      overlay.querySelector('#btn-reintentar')!.addEventListener('click', () => jugar(nivel));
      overlay.querySelector('#btn-menu')!.addEventListener('click', () => {
        visor.dispose();
        pantallaSeleccion(jugar);
      });
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

pantallaSeleccion(jugar);
