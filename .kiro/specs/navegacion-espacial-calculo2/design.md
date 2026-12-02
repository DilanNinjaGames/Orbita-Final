# Diseño — Órbita Final

Decisiones técnicas que satisfacen los requisitos de `requirements.md`. La implementación empieza por `src/domain/calculus` con sus pruebas, antes de cualquier código de interfaz.

## 1. Estructura de carpetas

```
.
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts            # base configurable, const NOMBRE_REPO
├── vitest.config.ts
├── .github/workflows/deploy.yml
├── public/
│   └── niveles/              # (opcional; también se puede importar desde src)
├── scripts/verificar-capas.mjs
├── src/
│   ├── domain/
│   │   └── calculus/         # NÚCLEO: puro, sin DOM, sin estado
│   │       ├── tipos.ts
│   │       ├── campo.ts
│   │       ├── derivadas.ts
│   │       ├── limites.ts
│   │       ├── linea.ts
│   │       └── triple.ts
│   ├── application/
│   │   ├── estado.ts         # EstadoNave, EstadoJuego
│   │   ├── bucle.ts          # paso fijo + acumulador
│   │   ├── fisica.ts         # integración, fuerza −∇f
│   │   ├── ruta.ts           # parametrización y ejecución de la ruta
│   │   └── reglas.ts         # victoria/derrota
│   ├── presentation/
│   │   ├── main.ts           # bootstrap
│   │   ├── mapaCalor.ts
│   │   ├── radar.ts
│   │   ├── hud.ts
│   │   ├── visor3d.ts
│   │   ├── entrada.ts
│   │   └── explicacion.ts
│   ├── infrastructure/
│   │   ├── niveles.ts       # carga + validación de JSON
│   │   ├── records.ts       # localStorage
│   │   └── niveles/*.json
│   └── estilos.css
└── README.md
```

## 2. Tipos de dominio (contratos)

```ts
// tipos.ts
export type Fuente = { x: number; y: number; masa: number; tipo: 'agujero' | 'magnetico' };
export type Nebulosa = { x: number; y: number; amplitud: number; sigma: number };
export type Punto = { x: number; y: number };
export type CampoEscalar = (x: number, y: number) => number;
export type Gradiente = { gx: number; gy: number; magnitud: number; direccion: number };
export type ResultadoLimite =
  | { tipo: 'existe'; valor: number }
  | { tipo: 'diverge' }
  | { tipo: 'noExiste'; valoresPorTrayectoria: { nombre: string; valor: number }[] };
export type Densidad = (x: number, y: number, z: number) => number;
export type Curva2D = { puntos: Punto[]; longitud: number };
```

`CampoEscalar` y `Densidad` son funciones puras constructoras (closures devueltas por fábricas), lo que permite testear cada módulo con funciones analíticas arbitrarias sin acoplar al JSON de niveles.

## 3. Módulos matemáticos

### campo.ts
- `construirCampo(fuentes): CampoEscalar` — f(x,y) = Σ −Mᵢ/√((x−xᵢ)²+(y−yᵢ)²+ε²) + B·(sin(αx)cos(βy)) solo para fuentes de tipo `magnetico` (la componente suave). ε = 50 (constante, evita singularidad).
- `muestrearMalla(f, x0, y0, ancho, alto, paso): number[][]` — matriz de (alto/paso+1)×(ancho/paso+1) para el mapa de calor. Cacheada en presentación, recalculada solo al cambiar fuentes.

### derivadas.ts
- `parcialX(f, x, y, h)`, `parcialY(...)` — diferencias centrales: (f(x+h,y)−f(x−h,y))/(2h).
- `gradiente(f, x, y, h): Gradiente` — compone las parciales; magnitud = √(gx²+gy²), direccion = atan2(gy, gx).
- Prueba contra f = x²y + sen(y) (analíticas 2xy y x²+cos y), tolerancia 1e-6 con h=1e-4, rango [−2,2].

### limites.ts
- `estimarLimite(g: CampoEscalar, a, b, opts): ResultadoLimite`
  - Trayectorias: rectas con θ ∈ {0, π/4, π/2, 3π/4} y parábola y = b + (x−a)²·signo.
  - Radios rₖ = 2⁻ᵏ, k = 0..10. Por trayectoria se evalúa g en el punto más cercano y se extrapola el valor (últimos dos radios, extrapolación lineal).
  - Clasificación: "diverge" si algún |valor| > 1e6 en radios pequeños; "noExiste" si la dispersión entre trayectorias > 1e-3; si no, "existe" con la media.
- `esPortal(g, a, b)` = estimarLimite existe && g(a,b) no definida (NaN/throw). Infraestructura de niveles marca el punto gemelo.
- Pruebas: (x²y)/(x²+y²)→0 existe; (xy)/(x²+y²) noExiste; 1/(x²+y²) diverge.

### linea.ts
- `parametrizarRuta(puntosMuestreados, n): Curva2D` — re-muestreo uniforme por longitud de arco (polilínea) a n puntos.
- `integralLinea(campo, ruta, {k, c, h, metodo: 'trapecio'|'simpson'}): number`
  - Integrandos: g(tᵢ) = k + c·‖∇f(r(tᵢ))‖. Trapecio: Σ (gᵢ+gᵢ₊₁)/2·Δsᵢ. Simpson 1/3 sobre abscisa = longitud de arco acumulada (n par).
  - `integralLineaAmbos()` devuelve ambos para comparar en modo explicación.
- Pruebas: recta con f constante ⇒ (k)·L; circunferencia ⇒ 2πR·k; f = a·x sobre recta horizontal ⇒ L·(k+c|a|). Error rel. < 1e-4 con n ≥ 100.

### triple.ts
- `construirDensidad(nebulosas): Densidad` — Σ A·exp(−‖p−c‖²/(2σ²)) (gaussiana 3D centrada en el centro de la nebulosa; el "z" de la nave es 0, la densidad se evalúa en 3D).
- `radiacionRiemann(densidad, cx, cy, cz, R, {nr, nθ, nφ}): number`
  - ∭ ρ dV ≈ Σ ρ(r,θ,φ)·r²·sen φ·Δr·Δθ·Δφ con mallas uniformes (θ∈[0,2π], φ∈[0,π]). Centros de celda (midpoint) para exactitud de segundo orden.
- `radiacionMonteCarlo(densidad, cx, cy, cz, R, N, semilla): number` — N puntos uniformes en la bola (muestreo con∛u), media·(4/3)πR³.
- Acumulación temporal en application: radiaciónAcumulada += radiaciónInstantánea·Δt.
- Pruebas: ρ constante ⇒ ρ·(4/3)πR³ (rel. <1e-2); gaussiana con R≥5σ ≈ A·(2π)^{3/2}σ³ (rel. <5%); MC vs Riemann <5% con semilla fija (generador LCG propio, determinista, documentado).

## 4. Application

- `estado.ts`: `EstadoJuego = { nave: {pos, vel}, combustible, radiacionAcumulada, nivel, ruta: RutaActiva|null, fase: 'jugando'|'ganado'|'perdido', motivo? }`. Sin DOM.
- `fisica.ts`: `aceleracion(estado, campo, entrada)` = empuje + G·(−∇f); integración semi-implícita de Euler con paso fijo Δt = 1/60 y acumulador (`bucle.ts`), render desacoplado.
- `ruta.ts`: conversión de polilínea del mouse a `Curva2D` (usa `parametrizarRuta`), costo previsto vía `integralLinea`, ejecución mueve la nave siguiendo los puntos a velocidad constante; gasto real integrado por segmentos recorridos.
- `reglas.ts`: puro — evalúa derrota (combustible ≤ 0, radiación > máximo, dist a agujero < horizonte) y victoria (dentro del círculo de salida).

## 5. Presentation

- `mapaCalor.ts`: canvas offscreen de baja resolución (paso 16 px de mundo); colormap azul→amarillo→rojo por cuantiles; recalcula solo si cambia el hash del nivel de fuentes.
- `radar.ts`: en la posición de la nave dibuja 3 flechas (∂f/∂x en rojo, ∂f/∂y en azul, −∇f en blanco) con escala logarítmica de longitud (clamp).
- `hud.ts`: DOM absolutamente posicionado sobre el canvas (HTML+CSS simple, sin framework): barras de combustible/radiación, costo previsto vs gasto, estado del límite cercano.
- `visor3d.ts`: Three.js, esfera wireframe + esfera coloreada (verde→rojo según radiaciónInstantánea/umbral), rotación automática lenta; renderer pequeño (~240×240). Se pausa si la pestaña no es visible.
- `explicacion.ts`: panel con pestañas por concepto; muestra fórmulas (texto pre-formateado, sin dependencia LaTeX) y valores vivos (‖∇f‖, trapecio vs Simpson, Riemann vs MC).
- `entrada.ts`: WASD/flechas, mouse para ruta (pointer events), teclas: E explicación, R reiniciar, Enter ejecutar ruta, Esc cancelar ruta.

## 6. Infrastructure

- `niveles.ts`: `cargarNivel(id)` — importa los JSON desde `src/infrastructure/niveles/*.json` (Vite los empaqueta; compatible con base), valida forma con guards tipados y devuelve `Nivel` (tipos definidos en application, infrastructure solo adapta).
- `records.ts`: get/set en localStorage con prefijo `orbita-final:` y try/catch (SSR/privado).
- JSON de nivel: `{ id, nombre, ancho, alto, salida: {x,y,radio}, fuentes: Fuente[], nebulosas: Nebulosa[], portales: [{a, b, gemelo, velocidadMin, velocidadMax}], horizonteAgujeros, combustibleInicial, radiacionMaxima, radioEscudo }`.

## 7. Despliegue

- `vite.config.ts`:
  ```ts
  const NOMBRE_REPO = 'orbita-final'; // ← cambiar por el nombre real del repo
  export default defineConfig({ base: `/${NOMBRE_REPO}/`, ... });
  ```
- `deploy.yml`: on push a main → npm ci → npm test (vitest --run) → npm run build → actions/upload-pages-artifact → actions/deploy-pages. Los tests corren antes del build; fallo de test = no deploy.
- **Verificación de capas** (`scripts/verificar-capas.mjs`): recorre `src/` y falla si domain importa del proyecto, application importa fuera de domain, o cualquier capa fuera de presentation importa presentation. presentation puede usar infrastructure (carga de niveles, récords). Se ejecuta en `pretest` y en CI.

## 8. Decisiones y alternativas descartadas

- **Simpson sobre longitud de arco** (no sobre t uniforme) para que la comparación trapecio/Simpson sea justa en curvas paramétricas arbitrarias.
- **LCG propio** en Monte Carlo en vez de `Math.random` para tests reproducibles.
- **Extrapolación Richardson-lite** (2 últimos radios) en límites para estabilizar el valor por trayectoria; alternativa descartada: usar solo el radio mínimo (más ruidoso).
- **Colormap por cuantiles** para que los 3 niveles se vean bien sin calibrar por nivel.
- **No OrbitControls** (import extra): rotación automática + arrastre manual con quaternions simples, menos dependencias que explicar.
