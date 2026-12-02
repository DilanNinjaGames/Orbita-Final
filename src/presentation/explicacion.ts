/**
 * Panel "modo explicación" (tecla E): para el concepto activo muestra
 * la FÓRMULA y el VALOR NUMÉRICO en vivo. Pensado para la defensa
 * oral del proyecto.
 */
import { gradiente } from '../domain/calculus/derivadas.js';
import { construirCampo } from '../domain/calculus/campo.js';
import { construirDensidad, radiacionMonteCarlo, radiacionRiemann } from '../domain/calculus/triple.js';
import type { EstadoJuego } from '../application/estado.js';
import { costoPrevisto } from '../application/ruta.js';

export interface Explicacion {
  root: HTMLElement;
  alternar(): void;
  actualizar(estado: EstadoJuego): void;
}

export function crearExplicacion(): Explicacion {
  const root = document.createElement('div');
  root.id = 'explicacion';
  root.hidden = true;
  const contenido = document.createElement('pre');
  root.appendChild(contenido);

  let visible = false;

  return {
    root,
    alternar(): void {
      visible = !visible;
      root.hidden = !visible;
    },
    actualizar(estado: EstadoJuego): void {
      if (!visible) return;
      const nivel = estado.nivel;
      const campo = construirCampo(nivel.fuentes);
      const g = gradiente(campo, estado.nave.pos.x, estado.nave.pos.y, 1);
      const densidad = construirDensidad(nivel.nebulosas);
      const R = nivel.radioEscudo;
      const { x, y } = estado.nave.pos;

      const riemann = radiacionRiemann(densidad, x, y, 0, R, { nr: 16, nTheta: 16, nPhi: 16 });
      const mc = radiacionMonteCarlo(densidad, x, y, 0, R, { muestras: 3000, semilla: 2026 });
      const costo =
        estado.rutaDibujada && estado.rutaDibujada.length > 1 ? costoPrevisto(campo, estado.rutaDibujada) : null;

      contenido.textContent = `MODO EXPLICACIÓN (E para ocultar)

1) DERIVADAS PARCIALES (diferencias centrales, h=1)
   ∂f/∂x = [f(x+h,y) − f(x−h,y)] / 2h = ${g.gx.toFixed(5)}
   ∂f/∂y = [f(x,y+h) − f(x,y−h)] / 2h = ${g.gy.toFixed(5)}
   ∇f = (${g.gx.toFixed(4)}, ${g.gy.toFixed(4)})
   ‖∇f‖ = ${g.magnitud.toFixed(4)}   dirección = ${((g.direccion * 180) / Math.PI).toFixed(1)}°
   Fuerza del juego: −∇f = (−${g.gx.toFixed(4)}, −${g.gy.toFixed(4)})

2) INTEGRAL DE LÍNEA (combustible)
   Combustible = ∫_C (k + c·‖∇f‖) ds,  k=0.02, c=6
${costo ? `   Ruta dibujada: trapecio = ${costo.trapecio.toFixed(3)} · Simpson = ${costo.simpson.toFixed(3)}` : '   (dibuja una ruta con el mouse para ver el costo)'}

3) INTEGRAL TRIPLE (radiación, escudo R=${R})
   ∭_escudo ρ dV  [Riemann esférico, dV = r²·senφ·dr·dθ·dφ]
   Riemann   = ${riemann.toFixed(5)} u
   MonteCarlo (N=3000, semilla fija) = ${mc.toFixed(5)} u
   Acumulada en el tiempo = ${estado.radiacionAcumulada.toFixed(3)} / máx ${nivel.radiacionMaxima}

4) LÍMITES: ver HUD ("límite cercano"), estimado por trayectorias
   (4 rectas + parábola, radios 2⁻⁰ … 2⁻¹⁰).`;
    },
  };
}
