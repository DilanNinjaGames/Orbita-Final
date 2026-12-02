# Órbita Final — navega el campo, escapa del agujero negro

Videojuego web arcade 2D (top-down) de navegación espacial donde el
temario de **Cálculo 2** es la mecánica real del juego: campos
escalares, derivadas parciales, límites en varias variables, integrales
de línea e integrales triples. Proyecto universitario (Jala
University, Capstone de Cálculo 2).

## Ejecución local

```bash
npm install
npm run dev        # servidor de desarrollo
npm test           # pruebas (Vitest, single-run) + verificador de capas
npm run test:coverage  # cobertura del núcleo matemático (umbral 90%)
npm run build      # compilación de producción en dist/
npm run preview    # sirve el build
```

## Cómo se juega

- **WASD / flechas**: empuje de la nave. La atracción gravitacional es
  siempre **−∇f** del potencial del nivel: los agujeros negros tiran.
- **Mouse**: dibuja una ruta. **Enter** la ejecuta (con costo
  previsto visible antes de ejecutarla), **Esc** la cancela.
- **R** reinicia el nivel, **E** activa el modo explicación.
- Ganas al entrar al círculo verde de salida. Pierdes si el
  combustible (integral de línea de tu ruta) llega a 0, si la
  radiación (integral triple en el escudo) satura, o si caes al
  horizonte de un agujero negro.
- Los **portales** son discontinuidades evitables: entra con la
  velocidad adecuada y te teletransportas.

## Arquitectura por capas (dependencias solo hacia abajo)

| Capa | Ruta | Responsabilidad |
|---|---|---|
| domain | `src/domain/calculus` | Núcleo matemático puro: sin DOM, sin canvas, sin estado global |
| application | `src/application` | Estado, bucle de paso fijo, física, reglas |
| presentation | `src/presentation` | Mapa de calor, radar, HUD, visor 3D, entrada |
| infrastructure | `src/infrastructure` | Niveles JSON y récords en localStorage |

`scripts/verificar-capas.mjs` (se ejecuta en `pretest`) falla si
aparece una importación hacia arriba o cruzada entre capas.

## Los métodos numéricos y su relación con el temario

Todo está implementado **a mano** (sin librerías matemáticas) en
`src/domain/calculus`, con comentarios que citan cada fórmula.

### 1. Campos escalares — `campo.ts`

`f(x, y) = Σ −Mᵢ / √((x−xᵢ)² + (y−yᵢ)² + ε²) +` componente magnética
(senos y cosenos). El término ε² regulariza la singularidad de cada
fuente. El **mapa de calor** es la visualización de los niveles de f
(muestreo `muestrearMalla`). *Tema: funciones de varias variables,
gráficas y nivel de superficies.*

### 2. Derivadas parciales y gradiente — `derivadas.ts`

Diferencias finitas centrales (error O(h²)):

```
∂f/∂x ≈ ( f(x+h, y) − f(x−h, y) ) / (2h)
∂f/∂y ≈ ( f(x, y+h) − f(x, y−h) ) / (2h)
```

El **radar** dibuja ∂f/∂x (rojo), ∂f/∂y (azul) y la fuerza de la
nave, **−∇f** (blanco). Prueba: contra las derivadas analíticas de
`f = x²y + sen(y)`, tolerancia 1e-6. *Tema: derivadas parciales,
gradiente, dirección de máximo crecimiento.*

### 3. Límites por trayectorias — `limites.ts`

`estimarLimite(g, a, b)` se acerca al punto por 4 rectas (0°, 45°,
90°, 135°) y una parábola, con radios 2⁻⁰ … 2⁻¹⁰, y clasifica:

- **existe** (dispersión entre trayectorias < 1e-3) → devuelve el valor;
- **no existe** (depende del camino) → zona "según trayectoria";
- **diverge** (|g| > 1e6) → zona inestable.

**Portales** = discontinuidad evitable: el límite existe pero `g(a,b)`
no está definida. Pruebas: `(x²y)/(x²+y²) → 0`, `(xy)/(x²+y²)` no
existe, `1/(x²+y²)` diverge. *Tema: límites y continuidad en varias
variables.*

### 4. Integral de línea — `linea.ts`

Combustible de una ruta `C`:

```
Combustible = ∫_C ( k + c·‖∇f(x, y)‖ ) ds
```

calculado con **regla del trapecio** y con **Simpson 1/3** (ambos
comparables en el HUD/modo explicación). La polilínea del mouse se
re-muestrea uniformemente por longitud de arco. Pruebas: recta con
f constante (k·L), circunferencia (2πR·k) y f = a·x (L·(k+c|a|)),
error relativo < 1e-4. *Tema: integrales de línea de campos
escalares.*

### 5. Integral triple — `triple.ts`

Radiación instantánea del escudo (bola de radio R centrada en la
nave):

```
Radiación = ∭_escudo ρ(x, y, z) dV,   ρ = Σ A·exp(−‖p−c‖²/2σ²)
```

- **Suma de Riemann en coordenadas esféricas** con el jacobiano
  `dV = r²·sen φ·dr·dθ·dφ`, centros de celda.
- **Monte Carlo** (N puntos uniformes en la bola, generador LCG con
  semilla fija) para comparar.

La radiación se **acumula en el tiempo** (multiplicando por el paso
fijo del bucle). Pruebas: ρ constante → `ρ·(4/3)πR³`, gaussiana con
R ≥ 5σ → `A·(2π)^{3/2}·σ³`, MC vs Riemann < 5%. *Tema: integral
triple, coordenadas esféricas, jacobiano.*

## Despliegue en GitHub Pages

1. Crea el repositorio con el nombre configurado en
   `vite.config.ts` (constante `NOMBRE_REPO`, por defecto
   `orbita-final`). Si el repo se llama distinto, cambia esa
   constante.
2. Haz push a la rama `main`: el workflow
   `.github/workflows/deploy.yml` ejecuta `npm ci`, `npm test`
   (si falla una prueba **no se despliega**) y `npm run build`,
   y publica `dist/` en Pages.
3. Activa Pages: **Settings → Pages → Source: GitHub Actions**.
4. El sitio queda en: `https://<tu-usuario>.github.io/<repo>/`.

Todos los recursos (niveles JSON, estilos) se importan desde `src/`
o se resuelven con la base de Vite; no hay rutas absolutas.

## Récords

Al ganar un nivel se guarda en `localStorage` el mejor resultado
(mayor combustible restante), con prefijo `orbita-final:`.
