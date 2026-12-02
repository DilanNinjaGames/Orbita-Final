# Diseño v2 — Órbita Final: UX, jugabilidad y gráficos

**Regla de oro: `src/domain/calculus` no se toca.** Todo lo nuevo vive en application, presentation e infrastructure y solo consume la API existente.

## 1. Máquina de estados (application)

`application/fases.ts`:

```ts
export type FaseJuego = 'menu' | 'comoJugar' | 'briefing' | 'planificacion' | 'vuelo' | 'resultado' | 'laboratorio';
export type Accion = 'JUGAR' | 'ABRIR_COMO_JUGAR' | 'CERRAR_COMO_JUGAR' | 'EMPEZAR' | 'LANZAR' | 'PAUSAR' | 'REANUDAR' | 'TERMINAR' | 'REINTENTAR' | 'SIGUIENTE' | 'AL_MENU' | 'ENTRAR_LAB' | 'SALIR_LAB';

const TRANSICIONES: Record<FaseJuego, Partial<Record<Accion, FaseJuego>>> = { ... };
export function transicion(fase, accion): FaseJuego  // ilegal ⇒ misma fase
```

`EstadoJuego` cambia `fase: FaseJuego` y gana `pausado: boolean`, `resultado: {gano, motivo, combustibleAhorrado, escudoRestante, score, rango} | null`. La simulación (`paso`) solo integra en `vuelo && !pausado` o `laboratorio`. `reglas.ts` en vuelo produce `resultado` en vez de mutar `fase` directamente (respeta la máquina).

Rango (FR-6.1): `application/rango.ts` — `calcularRango(estado, nivel): {score, rango}` puro + pruebas con estados sintéticos. Pesos/umbrales desde el JSON (defaults 0.6/0.4 y S 0.75, A 0.55, B 0.35).

Tutorial (FR-2.2): `tutorial: {paso: 0|1|2|3, omitido: boolean}` en el estado; avanzado por eventos de presentation (nodo movido, costo visto, LANZAR).

## 2. Infrastructure

- Niveles JSON ganan: `objetivoFrase`, `concepto`, `notas`, `pesosRango {combustible, escudo}`, `umbralesRango {S, A, B}`. `validarNivel` los valida con defaults.
- `records.ts` gana: `nivelSuperado(id)` / `estaDesbloqueado(indice)` (orden de la lista) y `mejorRango(id)` junto al récord existente.
- Nada de fuentes nuevas en domain: el **Laboratorio** define sus presets de `Fuente[]` en `infrastructure/laboratorio.ts` (pozo doble, silla/ondas, anillo: listas de fuentes con masas parametrizadas por el deslizador).

## 3. Ruta editable (presentation + application)

`presentation/rutaEditor.ts`:
- 4–6 **nodos de control** colocados sobre la línea A→B, arrastrables (pointer events, hit radius 24 px).
- La curva es **Catmull-Rom** (equivalente local a Bézier cúbica, más simple de muestrear) sobre los nodos; se muestrea a ~150 puntos.
- Al mover un nodo: re-muestreo con debounce 80 ms → actualiza `estado.rutaDibujada` (polilínea) → `costoPrevisto` (ya existe en application) alimenta HUD y LANZAR.
- Alternativa "trazo libre" configurable en un toggle (el dibujo por arrastre existente).
- `application/ruta.ts` no cambia: recibe la misma polilínea.

## 4. Módulos de presentación nuevos

- `estrellas.ts` — 3 capas, semilla por nivel (LCG propio local, no el de domain… domain lo expone; lo reusamos por import, permitido). Parpadeo sinusoidal, paralaje por mouse (offset ≤ 12 px·depth). Precalculado; dibujo barato por frame.
- `curvasNivel.ts` — **marching squares** sobre `Malla.valores` (matriz ya muestreada), ~8 niveles entre percentiles 10–90; trazado neón (stroke doble: glow con shadowBlur barato o línea gruesa translúcida + línea fina). Se recalcula junto al mapa de calor (misma caché).
- `particulas.ts` — pool fijo (600), emisión: estela (proporcional a velocidad), explosión (absorción), llegada al portal; update+draw con `globalCompositeOperation='lighter'`; factor global `tasaEfectos` (reducir efectos ⇒ 0.3).
- `camara.ts` — sacudida: `offset = ruido·intensidad` con intensidad ∝ cercanía a zona inestable (0 fuera), decay exponencial; aplicada como translate antes de dibujar el mundo; se desactiva con "reducir efectos".
- `audio.ts` — AudioContext perezoso (primera interacción). Motor: 2 osciladores (sierra 55 Hz + seno 110) → lowpass → gain ligado a ‖v‖. Alarma: beep 880 Hz con LFO de gate cuando `enZonaInestable`. Explosión: buffer de ruido con envolvente exponencial. Victoria: arpegio (523, 659, 784, 1046). `mute` persistente. Interfaz: `motor(v)`, `alarma(bool)`, `explotar()`, `ganar()`, `alternarMudo()`.
- `pantalla.ts` (gerente de pantallas DOM) — construye/elimina el DOM por fase con fundidos (clase `.fundido` + transición de opacidad 300 ms). El canvas central persiste entre fases (solo VUELO/PLANIFICACIÓN/LAB lo muestran).
- `visor3d` (extensión) — `THREE.Points` con ~200 posiciones fijas dentro de la bola (semilla LCG); `count` visible y color viran según radiaciónAcumulada/máximo.

## 5. Render del mundo (reescritura del dibujo)

Orden por frame: estrellas (con paralaje) → mapa de calor (canvas cacheado) → curvas de nivel (cacheado junto al mapa) → nebulosas multi-mancha (2–3 radiales por nebulosa, precalculadas en offscreen por nivel) → agujeros (disco + anillo cónico giratorio + glow) → zonas inestables (anillo punteado) → portales (pulso: radio + opacidad con `sin(t)`) → A/B con etiquetas → ruta coloreada por terciles de integrando → nave (orientada, glow, estela) → partículas (lighter) → radar. Cámara: `ctx.save(); translate(shake)`. La flecha guía a B se dibuja si dist(nave,B) > 300 px, en el borde.

Terciles del integrando: al calcular la vista previa ya se evalúa `k + c‖∇f‖` por nodo; se guardan los valores, se ordenan y se pintan por segmento.

## 6. Bucle y rendimiento

- `requestAnimationFrame` único; física con paso fijo solo en vuelo/laboratorio.
- Telemetría: recálculo completo a 10 Hz (`acumularTiempo % 0.1`), HUD DOM actualizado solo entonces.
- Estrellas: 240 estrellas; mapa de calor y curvas: solo al cambiar fuentes; nebulosas: offscreen por nivel; partículas: pool sin alocar.
- Visor 3D: render ≤ 30 Hz.

## 7. Tests nuevos (sin tocar los existentes)

- `fases.test.ts`: transiciones válidas e ilegales (tabla de casos).
- `rango.test.ts`: score/rango con estados sintéticos (combustible alto/escudo bajo y combinaciones, pesos del JSON).
- `bucle.test.ts`: en `planificacion` el paso no gasta combustible ni mueve la nave; `pausado` congela; en `vuelo` sí.
- Las 46 pruebas actuales siguen pasando sin edición.

## 8. Decisiones

- **Catmull-Rom en vez de Bézier por nodos**: muestreo directo sin resolver la cadena de Bernstein; visualmente equivalente para el jugador, menos código.
- **Marching squares** (no marching cubes) porque la malla es 2D; es el algoritmo clásico de isolíneas y fácil de explicar en la defensa.
- **AudioContext perezoso + unlock en primer pointerdown/keydown** (política de autoplay de Chrome).
- **Fondo de fuentes Google vía `<link>` con `font-display: swap`** y fallbacks `monospace`/`system-ui` en el stack CSS; el build no depende de la red para funcionar.
- **`pausado` como flag dentro de vuelo** (no fase aparte) para no duplicar transiciones.
