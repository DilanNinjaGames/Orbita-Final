# Tareas — Órbita Final

Orden estricto: primero domain/calculus completo con sus pruebas; después application; después presentation; infraestructura y despliegue al final.

## Fase 0 — Esqueleto
- [x] 1. Inicializar proyecto Vite + TypeScript (package.json, tsconfig, index.html mínimo, vitest.config, script verificar-capas). Sin UI más allá de un canvas vacío.
- [x] 2. Configurar scripts: dev, build, test (`vitest --run`), test:coverage (umbral 90% en src/domain/calculus), verificación de capas en pretest.

## Fase 1 — domain/calculus (con pruebas antes de avanzar)
- [x] 3. `tipos.ts`: Fuente, Nebulosa, Punto, CampoEscalar, Gradiente, ResultadoLimite, Densidad, Curva2D, opciones de métodos.
- [x] 4. `campo.ts`: construirCampo (Σ −M/√(d²+ε²) + componente senoidal) y muestrearMalla. Pruebas: una fuente más cerca ⇒ más negativo; masa 0 ⇒ 0; dimensiones de malla correctas.
- [x] 5. `derivadas.ts`: parcialX, parcialY, gradiente (diferencias centrales, h configurable). Pruebas contra f = x²y + sen(y) con tolerancia 1e-6 (h=1e-4).
- [x] 6. `limites.ts`: estimarLimite (4 rectas + parábola, radios 2⁻ᵏ), clasificación existe/diverge/noExiste, esPortal. Pruebas: (x²y)/(x²+y²)→0, (xy)/(x²+y²) noExiste, 1/(x²+y²) diverge, discontinuidad evitable detectada como portal.
- [x] 7. `linea.ts`: parametrizarRuta (re-muestreo uniforme), integralLinea trapecio y Simpson, integralLineaAmbos. Pruebas: recta f constante, circunferencia, f = a·x; error rel < 1e-4 con n ≥ 100.
- [x] 8. `triple.ts`: construirDensidad, radiacionRiemann (esféricas, jacobiano r²·senφ), radiacionMonteCarlo (LCG determinista). Pruebas: ρ constante = ρ(4/3)πR³; gaussiana R≥5σ ≈ A(2π)^{3/2}σ³; MC vs Riemann < 5%.
- [x] 9. Verificar cobertura ≥ 90% en domain/calculus y todos los tests en verde.

## Fase 2 — application
- [x] 10. `estado.ts`: tipos de EstadoJuego/EstadoNave, nivel activo, factory de estado inicial.
- [x] 11. `fisica.ts` + `bucle.ts`: aceleración = empuje + G·(−∇f), integración semi-implícita con paso fijo 1/60 y acumulador.
- [x] 12. `ruta.ts`: polilínea → Curva2D, costo previsto, ejecución con gasto real por segmento.
- [x] 13. `reglas.ts`: derrota (combustible, radiación, horizonte) y victoria (círculo de salida); pruebas de reglas puras con estados sintéticos.

## Fase 3 — infrastructure
- [x] 14. `niveles.ts` + 3 JSON con dificultad creciente (1: una fuente y una nebulosa; 2: campo magnético + portal; 3: múltiples agujeros, 2 nebulosas, portal obligatorio).
- [x] 15. `records.ts`: récords por nivel en localStorage con prefijo y try/catch.

## Fase 4 — presentation
- [x] 16. `mapaCalor.ts`: canvas offscreen en baja resolución, colormap por cuantiles, caché por hash de fuentes.
- [x] 17. `entrada.ts`: teclado (WASD/flechas), ruta con mouse, teclas E/R/Enter/Esc.
- [x] 18. `radar.ts` + `hud.ts`: flechas del gradiente y del −∇f; barras y números (combustible, radiación, límite detectado, costo previsto).
- [x] 19. `visor3d.ts`: Three.js, esfera coloreada por radiación, arrastre para rotar, tamaño pequeño.
- [x] 20. `explicacion.ts`: panel modo explicación con fórmulas y valores vivos.
- [x] 21. `main.ts`: integración completa, pantalla de selección de nivel, fin de partida, estilos.

## Fase 5 — despliegue y documentación
- [x] 22. `vite.config.ts` con NOMBRE_REPO y base; recursos vía import/BASE_URL.
- [x] 23. `.github/workflows/deploy.yml`: npm ci → test → build → Pages; sin deploy si falla test.
- [x] 24. README: ejecución local, activación de Pages, sección por método numérico con fórmula, ejemplo numérico y tema del temario.
- [x] 25. Verificación final: build limpio, tests verdes, coverage ≥ 90%, verificador de capas sin violaciones, `dist/` servible con base.
