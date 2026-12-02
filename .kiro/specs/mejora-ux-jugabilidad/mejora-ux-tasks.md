# Tareas v2 — UX, jugabilidad y gráficos

domain/calculus queda intacto. Orden: application puro con pruebas → infrastructure → presentation → integración → verificación.

## Fase A — application
- [x] A1. `fases.ts`: máquina de estados + `fases.test.ts` (transiciones legales e ilegales).
- [x] A2. `rango.ts`: score 60/40 configurable + umbrales S/A/B + `rango.test.ts`.
- [x] A3. `estado.ts`: `fase: FaseJuego`, `pausado`, `resultado`, tutorial; `reglas.ts` produce resultado vía la máquina; `bucle.ts` solo simula en vuelo(no pausado)/laboratorio; bucle no gasta nada fuera de vuelo. Tests de congelamiento.

## Fase B — infrastructure
- [x] B1. Niveles JSON: `objetivoFrase`, `concepto`, `notas`, `pesosRango`, `umbralesRango`; validación con defaults.
- [x] B2. `records.ts`: desbloqueo por nivel superado + mejor rango.
- [x] B3. `laboratorio.ts`: 4 presets de fuentes parametrizables por intensidad.

## Fase C — presentation (motores)
- [x] C1. `estrellas.ts` (parpadeo + paralaje, semilla por nivel).
- [x] C2. `curvasNivel.ts` (marching squares + neón), integrado a la caché del mapa de calor; paleta azul→magenta.
- [x] C3. `particulas.ts` (pool, lighter, estela/explosión/llegada) y `camara.ts` (sacudida).
- [x] C4. `audio.ts` (motor, alarma, explosión, victoria, mute persistente, unlock en 1ª interacción).
- [x] C5. `rutaEditor.ts` (nodos Catmull-Rom arrastrables + modo trazo libre + debounce).
- [x] C6. `visor3d` extendido con partículas verdes proporcionales a la radiación.

## Fase D — presentation (pantallas y HUD)
- [x] D1. `pantalla.ts`: gerente de pantallas con fundidos; menú (con bloqueos y récord), cómo jugar, briefing, planificación (tutorial N1), vuelo (pausa), resultado (métricas + rango + REINTENTAR/SIGUIENTE), laboratorio.
- [x] D2. HUD v2: barras con colores dinámicos, ruta coloreada por terciles, alertas priorizadas, LANZAR con advertencia, telemetría 10 Hz con tooltips, barra superior de objetivo, flecha guía a B, etiquetas A/B, portal pulsante.
- [x] D3. `estilos.css`: Orbitron/JetBrains Mono, paneles con borde luminoso, transiciones, responsive (letterboxing + dpr), focus visible, aria-labels.
- [x] D4. `main.ts`: reescritura integrando fases, motores y bucle; audio ligado a velocidad/zona; reducción de efectos.

## Fase E — verificación
- [x] E1. Tests: 46 existentes + nuevas, todo verde; verificador de capas OK.
- [x] E2. `npm run build` limpio; preview con base OK; humo de rendimiento (sin algoritmos O(n²) por frame).
- [x] E3. README actualizado (flujo de fases, controles, laboratorio, accesibilidad) y commit.
