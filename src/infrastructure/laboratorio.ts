/**
 * Modo LABORATORIO: presets de fuentes para explorar el campo
 * f(x, y) sin presión (sin combustible ni radiación). El deslizador
 * de intensidad escala las masas de las fuentes del preset.
 *
 * Todos los presets son listas de Fuente (domain/calculus/tipos):
 * el campo se construye con el MISMO construirCampo del núcleo.
 */
import type { Fuente } from '../domain/calculus/tipos.js';

export interface PresetLab {
  id: string;
  nombre: string;
  descripcion: string;
  fuentes: Fuente[];
}

const ANCHO = 1280;
const ALTO = 720;

/** Presets predefinidos. */
export const PRESETS_LAB: PresetLab[] = [
  {
    id: 'pozo-doble',
    nombre: 'Pozo doble',
    descripcion: 'Dos agujeros enfrentados: la nave cae hacia el más cercano (−∇f apunta a las masas).',
    fuentes: [
      { x: ANCHO / 2 - 260, y: ALTO / 2, masa: 1500, tipo: 'agujero' },
      { x: ANCHO / 2 + 260, y: ALTO / 2, masa: 1500, tipo: 'agujero' },
    ],
  },
  {
    id: 'onda-magnetica',
    nombre: 'Ondas magnéticas',
    descripcion: 'Solo fuentes magnéticas: f ondula suavemente con senos y cosenos.',
    fuentes: [
      { x: ANCHO / 2, y: ALTO / 2, masa: 1200, tipo: 'magnetico' },
      { x: 300, y: 200, masa: 600, tipo: 'magnetico' },
      { x: 980, y: 520, masa: 600, tipo: 'magnetico' },
    ],
  },
  {
    id: 'anillo',
    nombre: 'Anillo de masas',
    descripcion: 'Cuatro masas en círculo: en el centro el gradiente casi se anula.',
    fuentes: Array.from({ length: 4 }, (_, i) => {
      const ang = (i / 4) * Math.PI * 2;
      return {
        x: ANCHO / 2 + 280 * Math.cos(ang),
        y: ALTO / 2 + 280 * Math.sin(ang),
        masa: 1100,
        tipo: 'agujero' as const,
      };
    }),
  },
  {
    id: 'silla',
    nombre: 'Pozo y colina',
    descripcion: 'Un pozo profundo y una zona magnética: el mapa de calor muestra el contraste de niveles.',
    fuentes: [
      { x: 420, y: ALTO / 2, masa: 2200, tipo: 'agujero' },
      { x: 950, y: ALTO / 2, masa: 1500, tipo: 'magnetico' },
    ],
  },
];

/** Escala las masas del preset por la intensidad (0.1 … 3). */
export function fuentesConIntensidad(preset: PresetLab, intensidad: number): Fuente[] {
  return preset.fuentes.map((f) => ({ ...f, masa: Math.round(f.masa * intensidad) }));
}
