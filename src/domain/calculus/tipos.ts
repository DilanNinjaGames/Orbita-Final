/**
 * Tipos compartidos del núcleo matemático (capa domain/calculus).
 * Esta capa es PURA: sin DOM, sin canvas, sin estado global.
 * Ningún archivo de aquí importa de otras capas del proyecto.
 */

/** Punto en el plano del juego (coordenadas de mundo, en píxeles lógicos). */
export type Punto = { x: number; y: number };

/**
 * Fuente del campo escalar.
 * - 'agujero':  contribución gravitacional −M/√(d²+ε²)
 * - 'magnetico': componente suave de senos y cosenos
 * - 'roca':     colina gaussiana positiva h·exp(−d²/2σ²)
 *               (eleva f cerca de la roca; visible en el mapa de calor
 *               como zona cálida y encarece la integral de línea).
 *               masa = h (altura), sigma = dispersión (px).
 */
export type Fuente = {
  x: number;
  y: number;
  masa: number;      // M_i / h: si es 0 la fuente no aporta
  tipo: 'agujero' | 'magnetico' | 'roca';
  sigma?: number;    // dispersión de la gaussiana (solo tipo 'roca')
};

/** Nebulosa tóxica: gaussiana 3D de densidad centrada en (x, y) con z=0. */
export type Nebulosa = {
  x: number;
  y: number;
  amplitud: number; // A
  sigma: number; // desviación típica
};

/**
 * Campo escalar f(x, y). Función pura constructora: las fábricas
 * de campo.ts devuelven closures de este tipo.
 */
export type CampoEscalar = (x: number, y: number) => number;

/** Gradiente de f en un punto. */
export type Gradiente = {
  gx: number; // ∂f/∂x
  gy: number; // ∂f/∂y
  magnitud: number; // ‖∇f‖
  direccion: number; // atan2(gy, gx) en radianes
};

/** Resultado tipado del estimador de límites. */
export type ResultadoLimite =
  | { tipo: 'existe'; valor: number }
  | { tipo: 'diverge' }
  | {
      tipo: 'noExiste';
      valoresPorTrayectoria: { nombre: string; valor: number }[];
    };

/** Densidad volumétrica ρ(x, y, z) de las nebulosas. */
export type Densidad = (x: number, y: number, z: number) => number;

/** Curva plana parametrizada por puntos muestreados uniformemente. */
export type Curva2D = {
  puntos: Punto[]; // r(t_i), i = 0..n
  longitudesAcum: number[]; // longitud de arco acumulada s_i
  longitud: number; // longitud total L
};

/** Opciones comunes de los métodos de integral de línea. */
export type OpcionesLinea = {
  k: number; // costo base por unidad de longitud
  c: number; // peso del gradiente
  h: number; // paso de diferencias finitas para ∇f
  metodo: 'trapecio' | 'simpson';
};

/** Opciones del estimador de límites. */
export type OpcionesLimite = {
  radios?: number[]; // radios de aproximación decrecientes
  umbralDivergencia?: number; // |g| mayor que esto cerca del punto ⇒ diverge
  toleranciaTrayectorias?: number; // dispersión máxima entre trayectorias
};

/** Opciones de la suma de Riemann esférica. */
export type OpcionesRiemann = { nr: number; nTheta: number; nPhi: number };

/** Opciones de Monte Carlo (generador LCG determinista, semilla fija). */
export type OpcionesMonteCarlo = { muestras: number; semilla: number };

/** Malla de valores del campo para el mapa de calor. */
export type Malla = {
  valores: number[][];
  x0: number;
  y0: number;
  paso: number;
  columnas: number;
  filas: number;
};
