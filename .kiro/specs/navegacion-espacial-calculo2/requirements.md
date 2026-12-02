# Requisitos — "Órbita Final": navega el campo, escapa del agujero negro

Videojuego web arcade 2D (top-down) de navegación espacial donde el temario de Cálculo 2 (campos escalares, derivadas parciales, límites en varias variables, integrales de línea y triples) es la mecánica real del juego, no decoración.

Proyecto universitario para la materia de Cálculo 2. Toda la matemática numérica se implementa a mano, con comentarios que expliquen cada fórmula, porque el estudiante debe defenderla oralmente.

---

## 1. Requisitos técnicos (stack)

### FR-1.1 — Stack obligatorio
- **US-1:** Como estudiante, quiero el proyecto en TypeScript + Vite, sin frameworks de UI, para que el código sea el mío y fácil de explicar.
  - AC1: `package.json` solo incluye `vite`, `typescript`, `vitest`, `three`, `@types/three` y `jsdom` (o equivalente mínimo para Vitest). Cero frameworks de UI (React, Vue, etc.).
  - AC2: `npm run dev`, `npm run build`, `npm test` funcionan desde un clon limpio.

### FR-1.2 — Canvas 2D para el juego y mapas de calor
- **US-2:** Como jugador, quiero el juego y los mapas de calor renderizados en Canvas 2D, por rendimiento y control del código.
  - AC1: El mundo del juego, el mapa de calor y el radar se dibujan con la API de Canvas 2D (`<canvas>`).

### FR-1.3 — Three.js solo para el visor 3D del escudo
- **US-3:** Como estudiante, quiero un visor 3D pequeño de la esfera del escudo con Three.js, para visualizar la integral triple.
  - AC1: Three.js se usa únicamente en la capa de presentación, solo para el visor del escudo.
  - AC2: El visor es un canvas secundario pequeño (≤ 300 px aprox.) incrustado junto al HUD.

### FR-1.4 — Sin librerías matemáticas que resuelvan el cálculo
- **US-4:** Como estudiante, quiero implementar derivadas, límites e integrales a mano, para poder defender cada método.
  - AC1: Ninguna dependencia calcula derivadas, gradientes, límites o integrales (no `mathjs`, no `nerdamer`, etc.). `three` solo se usa para render, nunca para resolver matemática.
  - AC2: Cada método numérico está en `src/domain/calculus`, con comentario de cabecera que cita la fórmula que implementa y por qué se eligió ese método.

### FR-1.5 — Vitest
- **US-5:** Como estudiante, quiero pruebas con Vitest que contrasten cada método numérico contra resultados analíticos.
  - AC1: `npm test` ejecuta Vitest en modo single-run y sale con código 0.
  - AC2: Cobertura del directorio `src/domain/calculus` ≥ 90% (`npm run test:coverage` con umbral configurado).

---

## 2. Arquitectura por capas

### FR-2.1 — Cuatro capas, dependencias solo hacia abajo
- **US-6:** Como desarrollador, quiero una arquitectura en capas sin dependencias circulares, para que la matemática sea reutilizable y auditable.
  - AC1: `src/domain/calculus`: funciones puras, sin DOM, sin canvas, sin estado global, sin importar de otras capas. Verificable con una regla de lint por rutas de import (p. ej. `eslint` o script de verificación en CI) o con prueba de dependencias.
  - AC2: `src/application`: estado del juego (nave, combustible, radiación), bucle de paso fijo, reglas de victoria/derrota. Solo importa de `domain`.
  - AC3: `src/presentation`: render, HUD, radar, visor 3D, entrada de teclado/mouse. Solo importa `application`, `domain` y (para cargar niveles y guardar récords) `infrastructure`.
  - AC4: `src/infrastructure`: niveles JSON y récords en `localStorage`. No importa de `presentation`.
  - AC5: Existe una prueba o script que falla si aparece una importación hacia arriba o cruzada entre capas prohibidas.

---

## 3. Módulos matemáticos (domain/calculus)

Cada módulo con interfaz TypeScript tipada, fórmula comentada y pruebas unitarias contra resultados analíticos.

### FR-3.1 — Campos escalares
- **US-7:** Como jugador/estudiante, quiero el potencial gravitacional como campo escalar f(x, y) suma de fuentes, para que los obstáculos tengan base matemática real.
  - AC1: `f(x, y) = Σ_i −M_i / sqrt((x−x_i)² + (y−y_i)² + ε²)` más una componente magnética suave (combinación de senos y cosenos de x, y), con ε que evita la singularidad en el origen de cada fuente.
  - AC2: Nivel JSON define las fuentes: `[{x, y, masa, tipo}]` con tipo ∈ {agujero negro, magnético}.
  - AC3: API: `evaluarCampo(f, x, y)` y `muestrearMalla(f, paso, límites)` que devuelve una matriz de valores para el mapa de calor.
  - AC4: Pruebas: para una sola fuente, f crece (se hace más negativo) al acercarse; con masa 0 el término es 0; la malla devuelta tiene dimensiones correctas.

### FR-3.2 — Derivadas parciales y radar
- **US-8:** Como jugador, quiero ver ∂f/∂x, ∂f/∂y y ∇f, para dirigir la nave con la información del gradiente.
  - AC1: Diferencias finitas centrales con paso h configurable: ∂f/∂x ≈ (f(x+h, y) − f(x−h, y)) / (2h), análogo en y.
  - AC2: Funciones: `parcialX`, `parcialY`, `gradiente(f, x, y, h)` que devuelve {gx, gy, magnitud, dirección}.
  - AC3: La fuerza del juego es −∇f (empuje hacia el potencial decreciente… hacia las masas), usada en `application`.
  - AC4: El radar dibuja en la nave: dos flechas (una por eje, ∂f/∂x y ∂f/∂y) y el vector resultante −∇f.
  - AC5: Pruebas: contra derivadas analíticas de f(x,y) = x²y + sen(y): ∂f/∂x = 2xy, ∂f/∂y = x² + cos(y), con tolerancia explícita (p. ej. error absoluto < 1e-6 con h = 1e-4 y x, y ∈ [−2, 2]). Tolerancia documentada en el test.

### FR-3.3 — Límites (zonas inestables y portales)
- **US-9:** Como jugador, quiero que el juego detecte si un punto cercano tiene límite, diverge o no existe, para usarlo como zona inestable o portal.
  - AC1: `estimarLimite(g, a, b, opciones)` se acerca a (a, b) por trayectorias: al menos 4 rectas con ángulos distintos (0°, 45°, 90°, 135°) y una parábola (y = b + (x−a)²), con radios decrecientes (p. ej. r = 1, 0.5, 0.25, …, 1/1024).
  - AC2: Devuelve un tipo discriminado: `{tipo: "existe", valor}` | `{tipo: "diverge"}` | `{tipo: "noExiste", valoresPorTrayectoria}`. Criterio numérico: diverge si |g| > umbral grande (p. ej. 1e6) en radios pequeños; no existe si los valores límite por trayectoria difieren más que una tolerancia explícita (p. ej. 1e-3).
  - AC3: Zonas inestables: g = 1/(x²+y²) cerca de (0,0) clasifica "diverge"; un radio de exclusión alrededor de la singularidad daña/empuja la nave.
  - AC4: Portales: g con discontinuidad evitable (el límite existe pero g no está definida en el punto, p. ej. redefinida como NaN/undefined ahí). El juego marca el punto como portal; si la nave lo cruza con velocidad dentro de un rango configurado, se teletransporta al punto gemelo.
  - AC5: Pruebas con los tres clásicos: (x²y)/(x²+y²) → 0 "existe"; (xy)/(x²+y²) "noExiste"; 1/(x²+y²) "diverge".

### FR-3.4 — Integral de línea (combustible)
- **US-10:** Como jugador, quiero que el combustible gasto dependa de la integral de línea de la ruta, para planear rutas baratas.
  - AC1: La ruta dibujada con el mouse se parametriza como curva r(t) a partir de puntos muestreados (polilínea re-muestreada uniformemente).
  - AC2: Combustible = ∫_C (k + c·‖∇f(x, y)‖) ds, calculado con regla del trapecio y con Simpson 1/3; se puede elegir el método y el HUD permite comparar ambos valores.
  - AC3: ds = ‖r(t+Δt) − r(t)‖ acumulado sobre los segmentos; el integrando se evalúa con el gradiente de FR-3.2.
  - AC4: HUD muestra en tiempo real el combustible gastado por la ruta en ejecución y, antes de ejecutarla, una vista previa del costo (integral sobre la polilínea).
  - AC5: Pruebas: (a) línea recta donde f es constante ⇒ integral = (k + 0)·L exacta; (b) circunferencia de radio R con f constante ⇒ integral = 2πR·(k); (c) un caso con ‖∇f‖ constante conocido (f = a·x) sobre una recta horizontal de longitud L ⇒ integral = L·(k + c·|a|). Error relativo < 1e-4 para Simpson con ≥ 100 subintervalos.

### FR-3.5 — Integral triple (radiación en el escudo)
- **US-11:** Como jugador, quiero que la radiación absorbida sea la integral triple de la densidad de nebulosa dentro del escudo, para justificar el uso de integrales triples y coordenadas esféricas.
  - AC1: Escudo = bola de radio R centrada en la nave (esfera en el visor 3D).
  - AC2: Densidad ρ(x, y, z): suma de gaussianas 3D centradas en cada nebulosa, ρ = Σ A·exp(−‖p − c‖²/(2σ²)).
  - AC3: Radiación instantánea = ∭_{escudo} ρ dV, con suma de Riemann en coordenadas esféricas discretizando (r, θ, φ) y multiplicando por el jacobiano r²·sen φ. Alternativa Monte Carlo con N muestras uniformes en la bola para comparar (ambos valores visibles en modo explicación).
  - AC4: La radiación se acumula en el tiempo (integración temporal con el paso fijo del bucle) mientras la nave está en la nube; si supera el máximo, se pierde.
  - AC5: Pruebas: (a) ρ constante ⇒ resultado ≈ ρ·(4/3)πR³ con error relativo < 1e-2 para la malla esférica; (b) caso analítico: una gaussiana 3D integrada sobre toda la bola grande ≈ A·(2π)^(3/2)·σ³ (validado con R ≥ 5σ, tolerancia relativa 5%); (c) Monte Carlo converge al valor de Riemann dentro de un 5% con N suficientes (semilla fija).

---

## 4. Jugabilidad (application)

### FR-4.1 — Movimiento bajo −∇f
- **US-12:** Como jugador, quiero pilotar con el teclado bajo la fuerza −∇f, para sentir el campo gravitacional.
  - AC1: Empuje con 4 teclas (WASD / flechas) en 4 direcciones; la aceleración total = empuje del jugador + aceleración gravitacional derivada de −∇f escalada.
  - AC2: Bucle de juego con paso de tiempo fijo (p. ej. 1/60 s) y acumulador de tiempo, sin integración dependiente del framerate.

### FR-4.2 — Ruta dibujada con el mouse
- **US-13:** Como jugador, quiero dibujar una ruta con el mouse y ejecutarla, para planear con la vista previa de costo.
  - AC1: Al arrastrar el mouse se dibuja la polilínea; al soltar se muestra el costo previsto (FR-3.4 AC4) y un botón/tecla la ejecuta: la nave sigue la ruta a velocidad configurable.
  - AC2: Cancelar la ruta en ejecución devuelve control directo al teclado.

### FR-4.3 — Condiciones de victoria y derrota
- **US-14:** Como jugador, quiero reglas claras de ganar/perder.
  - AC1: Gana al llegar a la zona de salida (círculo de radio configurable en el JSON).
  - AC2: Pierde si: combustible ≤ 0; radiación acumulada > máximo; cae en un agujero negro (distancia al centro < radio del horizonte, definido en el JSON).
  - AC3: Pantalla de fin con el motivo y opción de reintentar el nivel.

### FR-4.4 — Tres niveles con dificultad creciente
- **US-15:** Como jugador, quiero 3 niveles que suban en dificultad.
  - AC1: 3 JSON en `src/infrastructure/niveles/` (o `public/` con BASE_URL) con: fuentes, nebulosas, portales, salida, radio del escudo, masa total, parámetros de combustible inicial y máximo de radiación.
  - AC2: Nivel 1: una fuente, una nebulosa, sin portal. Nivel 2: campo magnético y un portal. Nivel 3: múltiples agujeros negros, dos nebulosas y portal obligatorio para llegar a la salida barata.
  - AC3: Los niveles se cargan por `infrastructure` sin que `domain` conozca el JSON.

---

## 5. Presentación (presentation)

### FR-5.1 — Mapa de calor
- **US-16:** Como jugador, quiero un mapa de calor de f(x, y) para ver el campo antes de moverme.
  - AC1: Malla en baja resolución renderizada en un canvas offscreen; se recalcula solo si cambian las fuentes del nivel (cacheada), no cada frame.

### FR-5.2 — Radar y HUD
- **US-17:** Como jugador, quiero radar con flechas del gradiente y HUD con combustible, radiación y límite detectado.
  - AC1: Radar: en la posición de la nave, flechas de ∂f/∂x, ∂f/∂y y el vector −∇f (escala visual configurable).
  - AC2: HUD numérico y barras: combustible (restante y gasto de la ruta activa), radiación acumulada/máximo, y estado del límite en el punto cercano más relevante ("diverge", "noExiste", "existe: v").

### FR-5.3 — Visor 3D del escudo
- **US-18:** Como estudiante, quiero ver la esfera del escudo coloreada según la radiación del instante.
  - AC1: Three.js renderiza una esfera de radio R; su color va de verde a rojo según radiaciónInstantánea/umbral; se puede rotar con arrastre (OrbitControls manual o rotación automática).

### FR-5.4 — Modo explicación
- **US-19:** Como estudiante, quiero un panel opcional "modo explicación" que muestre fórmula y valor numérico actual del concepto activo, para usarlo en la defensa.
  - AC1: Toggle (tecla o botón) que muestra, según el concepto activo (gradiente, integral de línea, integral triple, límite): la fórmula en texto/LaTeX simple y los valores numéricos reales en vivo (p. ej. ‖∇f‖ actual, costo trapecio vs Simpson, Riemann vs Monte Carlo).

---

## 6. Infraestructura y despliegue

### FR-6.1 — Récords en localStorage
- **US-20:** Como jugador, quiero guardar récords por nivel.
  - AC1: Al ganar se guarda en `localStorage` el mejor tiempo/combustible sobrante por nivel, visible en una pantalla de selección.

### FR-6.2 — Despliegue en GitHub Pages
- **US-21:** Como estudiante, quiero el juego desplegado como sitio estático en GitHub Pages.
  - AC1: `vite.config.ts` define `const NOMBRE_REPO = '<repo>';` (constante única, fácil de cambiar) y `base: '/' + NOMBRE_REPO + '/'` (o `'/NOMBRE_REPO/'` para usuario.github.io se documenta el ajuste).
  - AC2: `.github/workflows/deploy.yml`: en push a `main` ejecuta `npm ci` → `npm test` → `npm run build` y publica `dist` con el action oficial de Pages; si una prueba falla, el flujo aborta y no se despliega.
  - AC3: Niveles JSON y recursos se referencian con `import` desde `src/` o con `import.meta.env.BASE_URL` + ruta desde `public/`; prohibido rutas absolutas que empiecen por `/`.
  - AC4: README incluye: cómo ejecutar localmente, los pasos Settings → Pages → Source: GitHub Actions, y el link esperado `https://<usuario>.github.io/<repo>/`.

---

## 7. Calidad y documentación

### FR-7.1 — README con sección matemática
- **US-22:** Como estudiante, quiero un README que explique cada método numérico y su relación con el temario de Cálculo 2.
  - AC1: README con: instrucciones (install, dev, test, build, deploy), mapa de capas, y una sección por método (diferencias centrales, límites por trayectorias, trapecio/Simpson, Riemann esférico, Monte Carlo) con la fórmula, un ejemplo numérico del propio juego y a qué tema del curso corresponde.

### FR-7.2 — Cobertura y honestidad numérica
- **US-23:** Como estudiante, quiero que cada resultado numérico tenga tolerancia explícita, para defender la exactitud.
  - AC1: Cada prueba numérica declara su tolerancia (absoluta o relativa) con comentario de justificación.
  - AC2: Cobertura `src/domain/calculus` ≥ 90% con `npm run test:coverage`.

---

## 8. Fuera de alcance (no se construirá)
- Multijugador, sonido/música, móvil/touch, editor de niveles visual, internacionalización, backend/servidor.
