# Requisitos — Mejoras de dificultad (niveles 2 y 3)

Restricciones duras:
- `src/domain/calculus` NO se toca, **salvo** añadir el tipo `'roca'` a `Fuente` para representar la colina gaussiana de cada roca. Esa adición es aditiva (los tests existentes de `'agujero'` y `'magnetico'` siguen pasando).
- Arquitectura por capas intacta (domain → application → presentation; infrastructure no importa presentation).
- Las 99 pruebas existentes siguen pasando. Las nuevas se añaden encima.

---

## Geometría de referencia

| Nivel | A | B | Recta A→B |
|---|---|---|---|
| 2 | (110, 600) | (1160, 140) | pendiente −0.438; pasa por (500, 547), (640, 397) |
| 3 | (100, 360) | (1180, 360) | horizontal y = 360 |

---

## FR-1 — Tipo de fuente `roca` en domain/calculus

**US-1:** Como estudiante, quiero que las rocas eleven el campo f(x,y) como colinas gaussianas, para que el mapa de calor y el costo de la integral de línea reflejen el obstáculo.

- AC1: `src/domain/calculus/tipos.ts` añade `'roca'` al discriminante de `Fuente`:
  ```ts
  tipo: 'agujero' | 'magnetico' | 'roca'
  ```
  `masa` representa la altura `h` y `sigma` (campo nuevo, opcional con default ε=50) la dispersión de la gaussiana. Alternativa sin romper tests: `masa` = h y se añade un campo `sigma?: number`.

- AC2: `src/domain/calculus/campo.ts` reconoce `tipo === 'roca'`:
  ```
  f_roca(x, y) = masa · exp( −((x−xr)²+(y−yr)²) / (2·sigma²) )
  ```
  El valor es POSITIVO (colina), no negativo como los pozos. Los tests existentes de `'agujero'` y `'magnetico'` no requieren `sigma` y no se modifican.

- AC3: Prueba: una fuente `roca` a (0,0) con masa=100, sigma=80 da f(0,0) = 100, f(80,0) = 100·exp(−0.5) ≈ 60.65, f(400,0) ≈ 0 (tolerancia 1e-6).

---

## FR-2 — Tipo `Roca` en application/estado (nuevo tipo de obstáculo)

**US-2:** Como desarrollador, quiero que el nivel defina rocas separadas de las fuentes gravitacionales, con radio de colisión y radio de influencia, para que la lógica de colisión y la visualización sean independientes.

- AC1: `src/application/estado.ts` añade:
  ```ts
  export interface Roca {
    id: string;         // para semilla de forma procedural
    x: number;
    y: number;
    radioColision: number;
    radioInfluencia: number; // hasta donde sube el costo
    // Órbita (desactivada por defecto)
    orbita?: {
      cx: number; cy: number; // centro
      radio: number;
      velocidadAngular: number; // rad/s, puede ser 0
    };
  }
  ```
- AC2: `Nivel` gana el campo `rocas: Roca[]` (default `[]` en el validador de infrastructure).
- AC3: `EstadoJuego` gana `tiempoVuelo: number` (segundos transcurridos desde LANZAR) para calcular la posición dinámica de las rocas orbitales en el instante t de la preview.

---

## FR-3 — Colisión ruta–roca y reglas de derrota

**US-3:** Como jugador, quiero que chocar con una roca en VUELO termine la partida.

- AC1: `src/application/reglas.ts` evalúa colisión roca–nave en cada paso: `dist(nave.pos, roca.pos_actual) < roca.radioColision` → derrota con motivo `"La sonda chocó con una roca"`.
- AC2: La posición actual de una roca con órbita se calcula en función del tiempo: `x(t) = cx + r·cos(ω·t + fase0)`, `y(t) = cy + r·sin(ω·t + fase0)`. Si `orbita` es undefined, la posición es fija.
- AC3: `src/application/bucle.ts` actualiza `tiempoVuelo += DT` durante VUELO.
- AC4: Las reglas se evalúan SOLO en VUELO y solo después de que la nave haya avanzado al menos un paso (ya garantizado por la máquina de estados).

---

## FR-4 — Advertencias en PLANIFICACIÓN

**US-4:** Como jugador, quiero ver en la fase de planificación si mi ruta choca con una roca o con un horizonte.

- AC1: La función de advertencia de `main.ts` (o `hud.ts`) revisa la polilínea de la ruta contra todos los `radioColision` de las rocas y los radios de los horizontes. Si cualquier punto de la ruta está a distancia < radioColision/horizonte del centro, activa la advertencia `"RUTA CHOCA CON UNA ROCA"` / `"RUTA CRUZA UN HORIZONTE DE SUCESOS"`.
- AC2: Para rocas con órbita, la posición usada en la preview es la correspondiente al tiempo estimado `t_paso = (distancia_acumulada_hasta_el_punto) / VEL_RUTA` (posición de la roca cuando la nave pasaría por ese segmento).
- AC3: El botón LANZAR muestra el aviso en rojo/advertencia si existe cualquiera de las dos condiciones, igual que la implementación existente para horizontes.
- AC4: La telemetría del HUD muestra, si hay rocas en el nivel, la distancia mínima de la ruta activa a la roca más cercana.

---

## FR-5 — Render de rocas (presentation)

**US-5:** Como jugador, quiero ver las rocas como asteroides irregulares, claramente distintos de los agujeros negros y los cubos naranjas.

- AC1: Cada roca se dibuja como un polígono de 7–10 vértices con radios variables entre `0.65·radioColision` y `1.35·radioColision`. Los vértices se generan proceduralmente con la semilla `id` de la roca (usando el LCG determinista ya disponible en `triple.ts`), de modo que la forma es siempre la misma para el mismo `id`.
- AC2: Paleta: relleno con un gradiente radial de tonos marrón/naranja oscuro (`#5a3a1a` al centro, `#3a2010` en el borde); borde luminoso tenue (`shadowBlur=8`, `shadowColor='rgba(220,140,60,0.5)'`). **No usa el color negro de los agujeros negros ni el naranja brillante de las zonas inestables.**
- AC3: Rotación lenta y continua: ángulo = `t · velocidadRotacion` (rad/s configurable, sugerido 0.15 rad/s). La velocidad de rotación se calcula en presentation a partir de la semilla, no viene del JSON.
- AC4: Si la roca tiene órbita activa, su posición en pantalla se actualiza cada frame según el tiempo visual (el mismo `t` del frame loop, no el `tiempoVuelo` de simulación).
- AC5: El radio de colisión se dibuja como un círculo discontinuo muy tenue (solo en modo desarrollo o con un flag `mostrarHitboxes` desactivado por defecto).
- AC6: Las rocas del nivel 2 son 6 en total (FR-6). El render existente de las fuentes `'magnetico'` (rombos cian) se elimina del nivel 2 ya que esa fuente pasa a usarse solo para el campo ondulado.

---

## FR-6 — Diseño del nivel 2: "El cinturón de rocas"

**US-6:** Como jugador, quiero que el nivel 2 me obligue a esquivar rocas y portales, con la integral de línea visible en el mapa de calor.

### Geometría

La recta A(110,600)→B(1160,140) tiene ecuación paramétrica `x=110+1050t, y=600−460t`. Posiciono las 6 rocas de modo que al menos una esté directamente sobre la recta (dentro de su radioColision) y las demás formen un corredor que obligue a curvar la ruta.

| id | x | y | radioColision | radioInfluencia | Sobre recta A→B | Órbita |
|---|---|---|---|---|---|---|
| r1 | 350 | 490 | 32 | 90 | sí (t≈0.228, y≈494) | fija |
| r2 | 560 | 384 | 28 | 80 | sí (t≈0.428, y≈403) | fija |
| r3 | 420 | 550 | 25 | 75 | cerca (arriba) | orbital: cx=420, cy=510, r=45, ω=0.18 rad/s |
| r4 | 680 | 310 | 30 | 85 | cerca (abajo) | orbital: cx=680, cy=355, r=55, ω=−0.14 rad/s |
| r5 | 820 | 265 | 26 | 78 | ligeramente sobre | fija |
| r6 | 950 | 220 | 24 | 72 | ligeramente sobre | orbital: cx=950, cy=265, r=48, ω=0.22 rad/s |

Verificación automática: la recta A→B muestreada a 100 puntos choca con r1 (dist ≈ 4 px < 32) y r2 (dist ≈ 19 px < 28).

### Contribución al campo f

Cada roca añade a `fuentes` una entrada `{tipo:'roca', x, y, masa: 150, sigma: 70}`. El mapa de calor mostrará colinas en esas posiciones, visibles como zonas cálidas.

### Ruta de referencia (nodos del editor Catmull-Rom)

Nodos: A(110,600) → (370,470) → (600,290) → (900,180) → B(1160,140).

Esta ruta rodea las rocas por arriba. Prueba automática: simular la ruta con estos 5 nodos → victoria con combustible > 20% y escudo > 30%.

### Capacidad del tanque y rango

- `combustibleInicial`: 110 (ya existente; verificar que la ruta de referencia deje ≥ 15%).
- Si el margen es < 15%, subir a 120.
- Umbral S: 0.65 (ruta óptima), A: 0.45, B: 0.28.

### Nombre y briefing

- `nombre`: "El cinturón de rocas"
- `objetivoFrase`: "Esquiva el cinturón de asteroides y usa el Portal para llegar a B: cada roca eleva el campo f y encarece tu ruta"
- `concepto`: "Integral de línea: las colinas gaussianas de las rocas aumentan ‖∇f‖ y por tanto el costo ∫(k+c·‖∇f‖)ds"

---

## FR-7 — Diseño del nivel 3: "La trampa central"

**US-7:** Como jugador, quiero que el agujero negro central me obligue a desviarme, eligiendo entre dos rutas asimétricas (una más corta pero con nebulosa, otra más larga pero limpia).

### Geometría

La línea A(100,360)→B(1180,360) es horizontal (y=360). Coloco el nuevo agujero en el centro del mapa.

**Fuentes actualizadas:**

| fuente | x | y | masa | tipo | notas |
|---|---|---|---|---|---|
| agujero central | 640 | 360 | 2200 | agujero | sobre la recta A→B, derrota segura |
| agujero sup-izq | 320 | 190 | 1600 | agujero | reubicado, alejado de la recta |
| agujero inf-izq | 420 | 540 | 1800 | agujero | reubicado, alejado de la recta |
| agujero sup-der | 960 | 190 | 1700 | agujero | nuevo, crea corredor estrecho |
| fuente magnética | 640 | 100 | 700 | magnetico | ondula f arriba del centro |

**Nebulosas:**
- nebulosa inferior: `{x:640, y:580, amplitud:0.035, sigma:95}` → la ruta que rodea por abajo la atraviesa.
- nebulosa superior: `{x:640, y:140, amplitud:0.025, sigma:80}` → la ruta por arriba la roza ligeramente.

**Efecto**: rodear por arriba pasa entre el agujero central y el sup-izq (campo caro pero poca radiación); rodear por abajo pasa por la nebulosa (campo más barato pero radiación acumulada).

### Ruta de referencia

Nodos: A(100,360) → (350,200) → (640,160) → (950,210) → B(1180,360).

Esta ruta rodea por arriba. Prueba automática: victoria con combustible > 10% y escudo > 40%.

### Nodos máximos

- `maxNodosControl: 7` (el editor ya soporta 4–6; con 7 el jugador puede curvar con más precisión).

### Capacidad del tanque y rango

- `combustibleInicial`: 130 (ajustado para que la ruta de referencia deje ≈ 15–25%).
- Umbral S: 0.65, A: 0.45, B: 0.28.

### Nombre y briefing

- `nombre`: "La trampa central"
- `objetivoFrase`: "Un agujero negro bloquea el camino directo; elige: rodear por arriba (caro) o por abajo (radiación)"
- `concepto`: "Integral triple del escudo vs integral de línea del costo: la decisión de ruta es un trade-off entre dos integrales"

---

## FR-8 — Nodos de control adicionales (editor)

**US-8:** Como jugador, quiero poder añadir un nodo extra sobre la curva si necesito más precisión.

- AC1: `src/presentation/rutaEditor.ts` recibe `maxNodos: number` (desde `Nivel.maxNodosControl`, default 6). Un clic sobre la curva (a < 20 px de la polilínea Catmull-Rom) inserta un nodo en ese punto, siempre que el total sea < `maxNodos`. Los extremos A y B nunca se insertan ni eliminan.
- AC2: `Nivel` gana `maxNodosControl?: number` con default 6 (campo opcional, infraestructura lo llena con default).
- AC3: El cursor cambia a "+" al pasar cerca de la curva y no estar sobre un nodo existente (cursor CSS `crosshair` ya es el default; al estar cerca se cambia a `copy`).

---

## FR-9 — Pruebas automáticas

**US-9:** Como estudiante, quiero pruebas que verifiquen que los niveles son completables exactamente de la manera planeada.

### Pruebas de regresión a añadir en `src/regresion-dificultad.test.ts`:

- **P1** — Ruta recta falla en nivel 2: simular la recta A→B → resultado `perdido` con motivo que contiene "roca".
- **P2** — Ruta recta falla en nivel 3: simular la recta A→B → resultado `perdido` con motivo que contiene "agujero".
- **P3** — Ruta de referencia gana en nivel 2: simular los 5 nodos de FR-6 → victoria con combustible restante > 15% del tanque y escudo > 30%.
- **P4** — Ruta de referencia gana en nivel 3: simular los 4 nodos de FR-7 → victoria con combustible restante > 10% y escudo > 40%.
- **P5** — Detección de colisión en el borde: una ruta que pasa a exactamente `radioColision − 1 px` de una roca → colisión detectada; a `radioColision + 1 px` → no detectada.
- **P6** — Detección de colisión con horizonte: punto a `radioAgujero − 1` → derrota; a `radioAgujero + 1` → sigue.
- **P7** — Roca eleva el costo: una ruta que pasa a < 1σ de una roca tiene un costo de integral de línea mayor que una ruta de igual longitud que pasa a > 4σ. El ratio debe ser > 1.1.
- **P8** — Tipo `'roca'` en campo.ts: prueba del AC3 de FR-1 (valores de f en centro, 1σ y 4σ).
- **P9** — Los tests existentes (campo, derivadas, límites, línea, triple, fases, rango, reglas, regresión de bugs) siguen pasando.

---

## FR-10 — Criterios de aceptación globales

- AC1: Es imposible pasar los niveles 2 y 3 siguiendo la recta por defecto (verificado por P1 y P2).
- AC2: Existe una solución probada por prueba para cada nivel (P3 y P4).
- AC3: Visualmente las rocas y los agujeros negros se distinguen sin dudas: rocas = polígono irregular marrón/naranja oscuro; agujeros = disco negro con anillo de acreción brillante.
- AC4: Todas las pruebas pasan (99 existentes + ≥ 9 nuevas).
- AC5: `npm run build` sin errores; verificador de capas sin violaciones.

---

## Fuera de alcance

- Rocas con física (rebote, colisiones entre rocas).
- Órbitas no circulares.
- Editor visual de posición de rocas.
- Cambios en los niveles 1 y el laboratorio.
