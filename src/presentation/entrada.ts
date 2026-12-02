/**
 * Entrada: teclado (empuje en 4 direcciones, WASD/flechas) y mouse
 * (dibujo de la ruta). La capa presentation traduce eventos DOM a
 * cambios en el estado de application; no contiene lógica de juego.
 */
import type { Punto } from '../domain/calculus/tipos.js';
import type { EstadoJuego } from '../application/estado.js';

export interface Entrada {
  /** Empuje normalizado actual (en [−1, 1] por eje). */
  empujeActual(): Punto;
  /** Señales de una sola vez, consumidas por main en cada frame. */
  senales: { ejecutarRuta: boolean; cancelarRuta: boolean; reiniciar: boolean; explicacion: boolean };
}

export function crearEntrada(
  canvas: HTMLCanvasElement,
  estado: EstadoJuego,
  alDibujar: (puntos: Punto[] | null) => void,
): Entrada {
  const teclas = new Set<string>();
  const senales = { ejecutarRuta: false, cancelarRuta: false, reiniciar: false, explicacion: false };

  const aCoordenadasMundo = (e: PointerEvent): Punto => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    teclas.add(e.key.toLowerCase());
    if (e.key === 'Enter') senales.ejecutarRuta = true;
    if (e.key === 'Escape') senales.cancelarRuta = true;
    if (e.key.toLowerCase() === 'r') senales.reiniciar = true;
    if (e.key.toLowerCase() === 'e') senales.explicacion = true;
  });
  window.addEventListener('keyup', (e) => teclas.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => teclas.clear());

  let dibujando = false;
  let puntos: Punto[] | null = null;

  canvas.addEventListener('pointerdown', (e) => {
    dibujando = true;
    puntos = [aCoordenadasMundo(e)];
    alDibujar(puntos);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dibujando || puntos === null) return;
    const p = aCoordenadasMundo(e);
    const ultimo = puntos[puntos.length - 1];
    // Muestreo del trazo: guardar solo si se movió lo suficiente.
    if (Math.hypot(p.x - ultimo.x, p.y - ultimo.y) > 4) {
      puntos.push(p);
      alDibujar(puntos);
    }
  });
  const terminar = (): void => {
    if (!dibujando) return;
    dibujando = false;
    if (puntos && puntos.length >= 2) {
      estado.rutaDibujada = puntos;
    } else {
      puntos = null;
      estado.rutaDibujada = null;
    }
    alDibujar(puntos);
  };
  canvas.addEventListener('pointerup', terminar);
  canvas.addEventListener('pointerleave', terminar);

  return {
    empujeActual(): Punto {
      let x = 0;
      let y = 0;
      if (teclas.has('a') || teclas.has('arrowleft')) x -= 1;
      if (teclas.has('d') || teclas.has('arrowright')) x += 1;
      if (teclas.has('w') || teclas.has('arrowup')) y -= 1;
      if (teclas.has('s') || teclas.has('arrowdown')) y += 1;
      const m = Math.hypot(x, y) || 1;
      return { x: x / m, y: y / m };
    },
    senales,
  };
}
