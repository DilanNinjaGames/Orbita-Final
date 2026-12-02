# Requisitos v2 — Órbita Final: UX, jugabilidad y gráficos

Segunda iteración del juego. **Restricción dura: la capa `src/domain/calculus` no se toca** (funciones y pruebas se mantienen exactamente como están; el verificador de capas sigue pasando). Los cambios viven en `application`, `presentation` e `infrastructure`.

Motivación: el nivel arranca sin tiempo para entender, la meta no es intuitiva y el aspecto es plano (HTML/CSS). Esta iteración convierte el juego en algo presentable y jugable sin explicación externa.

---

## 1. Flujo de juego: máquina de estados explícita

Estados: `MENU → BRIEFING → PLANIFICACION → VUELO → RESULTADO` (+ `LABORATORIO` opcional y `COMO_JUGAR`).

- **FR-1.1 — Estados con contrato.**
  - **US-1:** Como jugador, quiero una máquina de estados explícita en `application`, para que el flujo sea testeable y sin estados imposibles.
  - AC1: `application/fases.ts` define el tipo `FaseJuego` y `transicion(fase, accion)` con transiciones válidas e inválidas (acción ilegal = sin efecto). Pruebas unitarias de las transiciones (sin DOM).
  - AC2: `VUELO` solo se alcanza con la acción `LANZAR` del jugador; nunca automáticamente al entrar al nivel (responde al criterio "nunca empieza una partida sola").
  - AC3: `PLANIFICACION` y `BRIEFING` congelan la simulación física: el bucle no integra posición ni consume combustible/radiación.

- **FR-1.2 — MENÚ.**
  - **US-2:** Como jugador, quiero un menú con título, JUGAR, selector de niveles bloqueados hasta superar el anterior y "Cómo jugar".
  - AC1: El nivel N+1 aparece bloqueado (candado) hasta ganar el N; el estado de desbloqueo se persiste en localStorage (junto al récord).
  - AC2: Botón "Cómo jugar" abre una pantalla con controles y conceptos en texto corto.
  - AC3: El menú tiene fondo animado (campo de estrellas) y tipografía de título futurista.

- **FR-1.3 — BRIEFING.**
  - **US-3:** Como jugador nuevo, quiero una tarjeta antes de cada nivel con el objetivo en una frase, la función del nivel y el concepto de cálculo que practico.
  - AC1: Cada nivel JSON gana campos `objetivoFrase`, `concepto` y `notas` (texto breve) que el briefing muestra.
  - AC2: Botón EMPEZAR único para pasar a PLANIFICACIÓN; nada corre hasta entonces.

- **FR-1.4 — PLANIFICACIÓN.**
  - **US-4:** Como jugador, quiero planear la ruta con el tiempo detenido y ver el costo en vivo antes de arriesgar.
  - AC1: Trazo libre con el mouse/touch **o** curva Bézier con nodos arrastrables (una de las dos, elegible en configuración; por defecto Bézier con 4–6 nodos editables).
  - AC2: El costo estimado (integral de línea, trapecio y Simpson) se recalcula en vivo al mover un nodo, con debounce corto (≤ 100 ms).
  - AC3: Botón LANZAR pasa a VUELO. Botón LIMPIAR borra la ruta.
  - AC4: El render de PLANIFICACIÓN muestra la nave quieta en A y la vista previa coloreada por consumo (FR-3.2).

- **FR-1.5 — VUELO.**
  - **US-5:** Como jugador, quiero seguir la ruta con posibilidad de pausa y corrección manual.
  - AC1: La nave sigue la ruta parametrizada; tecla ESPACIO o botón PAUSA congela el bucle (sin gastar combustible).
  - AC2: Tras completar o abortar la ruta, el control manual (WASD) sigue disponible dentro de VUELO.
  - AC3: La sacudida de pantalla (FR-4.6) y las alarmas solo ocurren en VUELO.

- **FR-1.6 — RESULTADO.**
  - **US-6:** Como jugador, quiero un cierre claro con métricas y rango.
  - AC1: Pantalla con motivo (completado/fallido + causa), % de combustible ahorrado, escudo restante y rango S/A/B/C (FR-6.1).
  - AC2: Botones REINTENTAR (vuelve a PLANIFICACIÓN del mismo nivel) y SIGUIENTE (menú o briefing del siguiente, si existe).
  - AC3: Transición con fundido hacia/desde RESULTADO.

## 2. Meta intuitiva

- **FR-2.1 — Puntos A y B etiquetados.**
  - **US-7:** Como jugador, quiero ver "A · ESTACIÓN" en el origen y "B · PORTAL" en el destino, con el portal pulsando.
  - AC1: Etiquetas de texto sobre el canvas con estilo consistente.
  - AC2: El anillo del portal/salida pulsa (animación de radio/opacidad en el tiempo de render, no de física).
  - AC3: Si el destino está fuera del área visible o a más de N px, una flecha guía en el borde apunta hacia él (ángulo hacia B, clamp al borde del canvas).

- **FR-2.2 — Tutorial del nivel 1.**
  - **US-8:** Como jugador nuevo, quiero 3 pasos resaltados que pueda omitir.
  - AC1: En el nivel 1, PLANIFICACIÓN resalta secuencialmente: (1) arrastra los nodos, (2) observa el costo, (3) pulsa LANZAR. Cada paso se marca al cumplirse la acción.
  - AC2: Botón "Omitir tutorial" siempre visible; la preferencia se recuerda en localStorage.

- **FR-2.3 — Objetivo siempre visible.**
  - **US-9:** Como jugador, quiero el objetivo del nivel en una línea fija arriba.
  - AC1: Barra superior persistente en PLANIFICACIÓN y VUELO con `objetivoFrase` del JSON.

## 3. Feedback y HUD

- **FR-3.1 — Barras con cambio de color.**
  - **US-10:** Como jugador, quiero barras de combustible e integridad del escudo que cambien de color al acercarse al límite.
  - AC1: Verde > 50%, amarillo 25–50%, rojo < 25% del valor máximo; con animación de ancho (transición CSS o interpolación por frame).
  - AC2: "Integridad del escudo" = 1 − radiaciónAcumulada/máximo (escala 0–100%).

- **FR-3.2 — Ruta coloreada por consumo.**
  - **US-11:** Como jugador, quiero ver qué tramos de la ruta son caros.
  - AC1: La polilínea/curva se dibuja por segmentos con color según el integrando local k + c·‖∇f‖: verde (barato), amarillo (medio), rojo (caro), con umbrales relativos a la ruta (p. ej. terciles).
  - AC2: En VUELO, la parte recorrida se atenúa.

- **FR-3.3 — Alertas en pantalla.**
  - **US-12:** Como jugador, quiero avisos claros de peligro.
  - AC1: Banners no bloqueantes, uno a la vez con prioridad: ruta cruza horizonte de sucesos; combustible insuficiente para el costo estimado; radiación > 80% del máximo; límite divergente a menos de 2 radios de zona inestable.
  - AC2: En PLANIFICACIÓN, el botón LANZAR cambia a advertencia (color/ícono) si el costo previsto > combustible restante o la ruta cruza un horizonte.

- **FR-3.4 — Telemetría en vivo.**
  - **US-13:** Como estudiante, quiero el panel de datos matemáticos con toggle y tooltips.
  - AC1: Panel plegable con: f(x,y), ∂f/∂x, ∂f/∂y, |∇f|, integral de línea acumulada, integral triple del escudo (Riemann) y radar de límites (estado del límite cercano).
  - AC2: Cada símbolo tiene tooltip (title o equivalente) con explicación de una línea.
  - AC3: El cálculo de telemetría se limita a ≤ 10 Hz para no afectar los FPS.

## 4. Gráficos (Canvas 2D, sin imágenes externas)

- **FR-4.1 — Fondo de estrellas.**
  - **US-14:** Como jugador, quiero un fondo vivo.
  - AC1: 2–3 capas de estrellas con parpadeo (opacidad sinusoidal por estrella, fases aleatorias) y paralaje leve según la posición del mouse (desplazamiento proporcional al depth de la capa).
  - AC2: Generado proceduralmente con semilla por nivel (reproducible).

- **FR-4.2 — Mapa de calor y curvas de nivel.**
  - **US-15:** Como jugador, quiero leer el campo de un vistazo.
  - AC1: Paleta suave azul→magenta sobre la malla existente (misma caché por fuentes; solo cambia el colormap).
  - AC2: Curvas de nivel neón: sobre la malla se trazan isolíneas (marching squares sobre la matriz muestreada, implementado en `presentation`) con brillo suave y separación visual clara.

- **FR-4.3 — Agujeros negros con anillo de acreción.**
  - **US-16:** Como jugador, quiero agujeros negros que impongan respeto.
  - AC1: Disco negro central + anillo de acreción con degradado cónico giratorio (ctx.createConicGradient o aproximación con arcos), brillo con shadowBlur y rotación continua.
  - AC2: El giro y el brillo son de render (tiempo visual), no afectan la física.

- **FR-4.4 — Nebulosas y nave.**
  - **US-17:** Como jugador, quiero leer las zonas tóxicas y una nave con presencia.
  - AC1: Nebulosa: degradado radial verde translúcido, varias manchas superpuestas por nebulosa para que "se note" (no un solo círculo).
  - AC2: Nave orientada a la dirección del movimiento, con brillo y **estela de partículas** (emisión proporcional a la velocidad).

- **FR-4.5 — Partículas aditivas.**
  - **US-18:** Como jugador, quiero efectos de partículas.
  - AC1: Sistema de partículas propio (pool, sin alocaciones por frame) con `globalCompositeOperation = 'lighter'` para: estela, explosión al ser absorbida, llegada al portal.
  - AC2: Opción "reducir efectos" (FR-7.2) baja la tasa de emisión ~70% y desactiva la sacudida.

- **FR-4.6 — Sacudida y explosión.**
  - **US-19:** Como jugador, quiero sentir el peligro de las singularidades.
  - AC1: Dentro de la zona inestable, sacudida de cámara proporcional a la cercanía (offset aleatorio acotado, decae al salir).
  - AC2: Al ser absorbido: explosión de partículas + fundido rápido a RESULTADO.

- **FR-4.7 — Estética y transiciones.**
  - **US-20:** Como jugador, quiero un estilo HUD de ciencia ficción.
  - AC1: Tipografías: Orbitron (títulos) y JetBrains Mono (datos), servidas por Google Fonts (única referencia externa; con fallback a monospace/system si no carga).
  - AC2: Paneles con borde luminoso (glow) sobre fondo translúcido oscuro; acentos neón (cian/magenta/verde).
  - AC3: Transiciones entre pantallas con fundido (overlay de opacidad animada ≥ 250 ms).

- **FR-4.8 — Visor 3D del escudo.**
  - **US-21:** Como estudiante, quiero ver la radiación acumulada en la esfera.
  - AC1: Esfera de alambre giratoria (three.js, ya existe) + **partículas verdes dentro** cuya cantidad/brillo es proporcional a la radiación acumulada (Points con posiciones aleatorias en la bola, semilla fija).

## 5. Audio (Web Audio API, sintetizado)

- **FR-5.1 — Sonidos sintetizados.**
  - **US-22:** Como jugador, quiero audio sin archivos externos.
  - AC1: `presentation/audio.ts` sintetiza: zumbido del motor (oscilador + filtro, ganancia ligada a la velocidad), alarma cerca de singularidad (beep intermitente), explosión (ruido con envolvente), acorde ascendente al ganar (3–4 notas).
  - AC2: El AudioContext solo se crea tras la primera interacción del usuario (política de autoplay); antes de eso el juego es silencioso sin errores.
  - AC3: Botón de silencio persistente (icono, estado en localStorage), accesible en todas las fases.

## 6. Puntuación y progresión

- **FR-6.1 — Rango S/A/B/C.**
  - **US-23:** Como jugador, quiero una nota de desempeño.
  - AC1: Score = 60%·combustibleAhorrado + 40%·escudoRestante (pesos configurables en el JSON del nivel: `pesosRango {combustible, escudo}`).
  - AC2: Umbrales configurables por JSON (por defecto: S ≥ 0.75, A ≥ 0.55, B ≥ 0.35, C resto). Prueba unitaria del cálculo con estados sintéticos.
  - AC3: El mejor rango por nivel se guarda en localStorage (convive con el récord actual de combustible).

- **FR-6.2 — Modo Laboratorio.**
  - **US-24:** Como estudiante, quiero explorar el cálculo sin presión.
  - AC1: Entrada desde el MENÚ (sin bloqueo, sin combustible/radiación): elegir f(x, y) entre 2–6 predefinidas (p. ej. pozo doble, silla, ondas, anillo) y ajustar intensidad con un deslizador.
  - AC2: El laboratorio reusa `construirCampo`/`muestrearMalla`/`gradiente` tal cual (solo construye distintas listas de fuentes); mapa de calor + radar + telemetría activos; la nave se mueve libre sin condiciones de derrota.
  - AC3: Salir del laboratorio vuelve al MENÚ.

## 7. Responsivo y accesibilidad

- **FR-7.1 — Canvas adaptable y táctil.**
  - **US-25:** Como jugador, quiero jugar en cualquier tamaño de ventana y con touch.
  - AC1: El canvas escala al contenedor manteniendo el aspecto del nivel (letterboxing), con devicePixelRatio para nitidez.
  - AC2: Pointer events (ya usados) cubren mouse y táctil; los nodos Bézier son arrastrables con dedo (radio de hit ≥ 24 px).
  - AC3: Prueba de humo de que el mapa de calor y el radar no dependen del tamaño del canvas.

- **FR-7.2 — Accesibilidad.**
  - **US-26:** Como jugador sensible al movimiento, quiero reducir efectos.
  - AC1: Opción "reducir efectos" (menú/pausa): baja partículas y desactiva sacudida y paralaje.
  - AC2: Contraste mínimo AA en textos del HUD (verificado con las combinaciones usadas: texto claro sobre panel oscuro ≥ 7:1 ideal, ≥ 4.5:1 mínimo).
  - AC3: Todos los botones tienen `aria-label` y son navegables por teclado (focus visible).

## Criterios de aceptación globales

- Al abrir el juego nunca empieza una partida sola (se requiere MENÚ → BRIEFING → EMPEZAR → LANZAR).
- Un jugador nuevo entiende el objetivo sin explicación externa (briefing + etiquetas A/B + tutorial N1 + barra superior).
- `npm test` sigue en verde con las 46 pruebas existentes de domain/calculus sin modificaciones, más las nuevas de fases/rango. El verificador de capas sigue pasando.
- Rendimiento objetivo: 60 FPS en un portátil normal (partículas con pool, mapa de calor cacheado, telemetría ≤ 10 Hz, render de estrellas/isolíneas precalculado por frame barato).
- Sigue desplegable en GitHub Pages (build + base intactos; Google Fonts vía CDN con fallback).

## Fuera de alcance de esta iteración
- Multijugador, sonido musical de fondo compuesto, editor de niveles visual, internacionalización, guardado en la nube, cambiar la matemática del núcleo.
