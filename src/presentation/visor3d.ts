/**
 * Visor 3D del escudo (Three.js, capa presentation).
 *
 * Muestra la bola del escudo coloreada de verde a rojo según la
 * radiación instantánea ∭ρdV / umbral. Rotación automática lenta y
 * arrastre manual (sin OrbitControls para no sumar dependencias).
 */
import * as THREE from 'three';
import { crearLCG } from '../domain/calculus/triple.js';
import type { EstadoJuego } from '../application/estado.js';

const TAMANO = 240;

export interface Visor3D {
  dom: HTMLElement;
  actualizar(estado: EstadoJuego): void;
  dispose(): void;
}

export function crearVisor3D(): Visor3D {
  const dom = document.createElement('div');
  dom.id = 'visor3d';
  dom.style.width = `${TAMANO}px`;
  dom.style.height = `${TAMANO}px`;
  dom.title = 'Escudo: ∭ ρ dV dentro de la bola';

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camara.position.set(0, 0, 4);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(TAMANO, TAMANO);
  dom.appendChild(renderer.domElement);

  // Esfera del escudo (color dinámico).
  const material = new THREE.MeshStandardMaterial({
    color: 0x22cc44,
    transparent: true,
    opacity: 0.75,
    roughness: 0.35,
  });
  const esfera = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
  escena.add(esfera);

  // Rejilla para apreciar la esfera y su volumen.
  const rejilla = new THREE.Mesh(
    new THREE.SphereGeometry(1.02, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.25 }),
  );
  escena.add(rejilla);

  // Nave al centro (pequeño cono).
  const nave = new THREE.Mesh(
    new THREE.ConeGeometry(0.08, 0.25, 12),
    new THREE.MeshStandardMaterial({ color: 0xddddff }),
  );
  escena.add(nave);

  // Partículas verdes: posiciones fijas en la bola (semilla LCG);
  // la CANTIDAD visible es proporcional a la radiación acumulada.
  const N_PARTICULAS = 220;
  const lcg = crearLCG(99);
  const posiciones = new Float32Array(N_PARTICULAS * 3);
  for (let i = 0; i < N_PARTICULAS; i++) {
    const theta = 2 * Math.PI * lcg();
    const cosPhi = 1 - 2 * lcg();
    const r = Math.cbrt(lcg()) * 0.95;
    const sinPhi = Math.sqrt(1 - cosPhi * cosPhi);
    posiciones[i * 3] = r * sinPhi * Math.cos(theta);
    posiciones[i * 3 + 1] = r * sinPhi * Math.sin(theta);
    posiciones[i * 3 + 2] = r * cosPhi;
  }
  const geometriaPuntos = new THREE.BufferGeometry();
  geometriaPuntos.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
  const materialPuntos = new THREE.PointsMaterial({
    color: 0x44ff88,
    size: 0.045,
    transparent: true,
    opacity: 0.9,
  });
  const puntos = new THREE.Points(geometriaPuntos, materialPuntos);
  escena.add(puntos);

  escena.add(new THREE.AmbientLight(0xffffff, 0.6));
  const luz = new THREE.DirectionalLight(0xffffff, 1.2);
  luz.position.set(3, 3, 5);
  escena.add(luz);

  // Rotación: automática + arrastre.
  let angY = 0;
  let angX = 0.35;
  let arrastrando = false;
  let ultimoX = 0;
  let ultimoY = 0;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    arrastrando = true;
    ultimoX = e.clientX;
    ultimoY = e.clientY;
  });
  window.addEventListener('pointerup', () => (arrastrando = false));
  window.addEventListener('pointermove', (e) => {
    if (!arrastrando) return;
    angY += (e.clientX - ultimoX) * 0.01;
    angX += (e.clientY - ultimoY) * 0.01;
    ultimoX = e.clientX;
    ultimoY = e.clientY;
  });

  let activo = true;
  let ultimaActualizacion = 0;

  const actualizar = (estado: EstadoJuego): void => {
    if (!activo || Date.now() - ultimaActualizacion < 33) return;
    ultimaActualizacion = Date.now();

    // Color verde → rojo según saturación de radiación instantánea.
    const t = Math.min(1, estado.radiacionInstantanea / 0.05);
    const color = new THREE.Color().setHSL(0.33 * (1 - t), 0.9, 0.45);
    material.color.copy(color);

    // Partículas visibles ∝ radiación acumulada / máximo.
    const proporcion = Math.min(1, estado.radiacionAcumulada / estado.nivel.radiacionMaxima);
    geometriaPuntos.setDrawRange(0, Math.round(N_PARTICULAS * proporcion));
    materialPuntos.opacity = 0.35 + 0.55 * proporcion;

    if (!arrastrando) angY += 0.004; // rotación automática
    escena.rotation.set(angX, angY, 0);

    renderer.render(escena, camara);
  };

  // Pausar cuando la pestaña no es visible.
  document.addEventListener('visibilitychange', () => {
    activo = !document.hidden;
  });

  return {
    dom,
    actualizar,
    dispose(): void {
      renderer.dispose();
      material.dispose();
      esfera.geometry.dispose();
      rejilla.geometry.dispose();
      geometriaPuntos.dispose();
      materialPuntos.dispose();
      dom.remove();
    },
  };
}
