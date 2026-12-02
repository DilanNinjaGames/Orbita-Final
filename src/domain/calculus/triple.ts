/**
 * INTEGRAL TRIPLE: radiación absorbida por el escudo.
 *
 * El escudo es una bola de radio R centrada en la nave. La densidad
 * de la nube tóxica es una suma de gaussianas 3D:
 *
 *   ρ(x, y, z) = Σ_j  A_j · exp( −‖p − c_j‖² / (2σ_j²) )
 *
 * La radiación instantánea es:
 *
 *   Radiación = ∭_{escudo} ρ dV
 *
 * MÉTODO 1 — SUMA DE RIEMANN EN COORDENADAS ESFÉRICAS:
 *   Al cambiar a esféricas, dV = r²·sen(φ)·dr·dθ·dφ  (el JACOBIANO
 *   de la transformación). Discretizamos r∈[0,R], θ∈[0,2π], φ∈[0,π]
 *   con celdas uniformes y evaluamos en los CENTROS de celda (regla
 *   del punto medio, error O(Δ) por dimensión):
 *
 *   ∭ ρ dV ≈ Σ Σ Σ ρ(r,θ,φ) · r²·sen φ · Δr·Δθ·Δφ
 *
 * MÉTODO 2 — MONTE CARLO:
 *   N puntos ALEATORIOS uniformes en la bola (muestreo con ∛u del
 *   radio para compensar que el volumen crece como r³):
 *   ∭ ρ dV ≈ V · (1/N) Σ ρ(p_i),  con V = (4/3)πR³.
 *   El error decrece como 1/√N y no depende de la dimensión, pero es
 *   probabilístico. Usamos un generador LCG determinista con semilla
 *   fija para que las pruebas y el modo explicación sean reproducibles.
 *
 * Temario: integral triple, cambio a coordenadas esféricas, jacobiano.
 */
import type { Densidad, Nebulosa, OpcionesMonteCarlo, OpcionesRiemann } from './tipos.js';

/**
 * Construye ρ(x, y, z) como suma de gaussianas 3D centradas en las
 * nebulosas (todas con z = 0: la nave navega en el plano galáctico).
 */
export function construirDensidad(nebulosas: readonly Nebulosa[]): Densidad {
  return (x: number, y: number, z: number): number => {
    let total = 0;
    for (const neb of nebulosas) {
      const dx = x - neb.x;
      const dy = y - neb.y;
      const dz = z - 0;
      const d2 = dx * dx + dy * dy + dz * dz;
      total += neb.amplitud * Math.exp(-d2 / (2 * neb.sigma * neb.sigma));
    }
    return total;
  };
}

/**
 * Volumen de una bola de radio R: V = (4/3)πR³.
 */
export function volumenBola(R: number): number {
  return (4 / 3) * Math.PI * R * R * R;
}

/**
 * Radiación instantánea por SUMA DE RIEMANN en coordenadas esféricas.
 *
 * Los límites de integración en esféricas (bola completa):
 *   r ∈ [0, R],  θ ∈ [0, 2π],  φ ∈ [0, π]
 * Cada celda (i, j, k) se evalúa en su centro:
 *   r_i = (i + ½)Δr,  θ_j = (j + ½)Δθ,  φ_k = (k + ½)Δφ
 * y se acumula ρ · r² · sen φ · Δr Δθ Δφ.
 */
export function radiacionRiemann(
  densidad: Densidad,
  cx: number,
  cy: number,
  cz: number,
  R: number,
  opts: OpcionesRiemann,
): number {
  const dr = R / opts.nr;
  const dTheta = (2 * Math.PI) / opts.nTheta;
  const dPhi = Math.PI / opts.nPhi;
  let suma = 0;
  for (let i = 0; i < opts.nr; i++) {
    const r = (i + 0.5) * dr; // centro de celda en r
    for (let j = 0; j < opts.nTheta; j++) {
      const theta = (j + 0.5) * dTheta; // centro en θ
      for (let k = 0; k < opts.nPhi; k++) {
        const phi = (k + 0.5) * dPhi; // centro en φ
        // Coordenadas cartesianas del centro de celda.
        const x = cx + r * Math.sin(phi) * Math.cos(theta);
        const y = cy + r * Math.sin(phi) * Math.sin(theta);
        const z = cz + r * Math.cos(phi);
        // JACOBIANO: dV = r²·sen(φ)·dr·dθ·dφ
        suma += densidad(x, y, z) * r * r * Math.sin(phi) * dr * dTheta * dPhi;
      }
    }
  }
  return suma;
}

/**
 * Generador lineal congruencial (LCG) determinista.
 * x_{n+1} = (a·x_n + c) mod m, con a = 1664525, c = 1013904223,
 * m = 2³² (clásico de Numerical Recipes). Devuelve valores en [0, 1).
 */
export function crearLCG(semilla: number): () => number {
  let estado = semilla >>> 0;
  return () => {
    estado = (Math.imul(estado, 1664525) + 1013904223) >>> 0;
    return estado / 4294967296;
  };
}

/**
 * Radiación instantánea por MONTE CARLO.
 *
 * Muestreo uniforme en la bola: dirección aleatoria uniforme (dos
 * ángulos) y radio r = R·∛u (u uniforme en [0,1)), que compensa el
 * crecimiento del volumen como r³. Estimador:
 *   ∭ ρ dV ≈ V · promedio de ρ en los N puntos.
 */
export function radiacionMonteCarlo(
  densidad: Densidad,
  cx: number,
  cy: number,
  cz: number,
  R: number,
  opts: OpcionesMonteCarlo,
): number {
  const aleatorio = crearLCG(opts.semilla);
  let suma = 0;
  for (let i = 0; i < opts.muestras; i++) {
    // Dirección uniforme en la esfera (método de Marsaglia es más caro;
    // para densidades suaves basta con θ, φ uniformes en el ángulo sólido).
    const theta = 2 * Math.PI * aleatorio();
    const cosPhi = 1 - 2 * aleatorio(); // cos(φ) uniforme en [−1, 1]
    const r = R * Math.cbrt(aleatorio()); // ∛u compensa el jacobiano r²
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const x = cx + r * sinPhi * Math.cos(theta);
    const y = cy + r * sinPhi * Math.sin(theta);
    const z = cz + r * cosPhi;
    suma += densidad(x, y, z);
  }
  return volumenBola(R) * (suma / opts.muestras);
}
