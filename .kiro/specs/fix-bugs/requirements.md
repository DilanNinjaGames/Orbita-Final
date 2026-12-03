# Requisitos — Corrección de 3 bugs (evidencia + fixes)

Restricciones: **no se cambia la arquitectura por capas** ni se rompen
las pruebas existentes de `domain/calculus` (que siguen pasando
intactas). La matemática pura del núcleo (gradiente, Riemann
esférico) no se modifica; los límites y escalas se aplican en el
modelo de costo/dosis (application) y la configuración (infrastructure).

---

## EVIDENCIA RECOGIDA (diagnóstico ejecutado, `src/diagnostico-bugs.test.ts`)

### Bug 1 — muerte instantánea en niveles 2 y 3 ("sin combustible")

| Nivel | Tanque | Costo ruta por defecto (Simpson) | ‖∇f‖ máx en ruta | Costo 1er fotograma | Dist. mín. ruta→agujero | Resultado simulación |
|---|---|---|---|---|---|---|
| 1 | 100 | **99.65** | 0.0305 (×6 = 0.18/px) | 0.12 | 160 px | muere a los 3.88 s **por radiación** (combustible 53 restante) |
| 2 | 90 | **28 567** | **6.87** (×6 = 41/px) | **85.8** | **11 px** (< horizonte 30) | muere en **2 pasos (0.03 s)**: "Te quedaste sin combustible" |
| 3 | 80 | **21 399** | **3.48** (×6 = 21/px) | **63.2** | 180/200/100 px | muere en **2 pasos (0.03 s)**: "Te quedaste sin combustible" |

**Causa raíz (tres factores):**
1. **Gradiente sin tope en el costo**: c·‖∇f‖ alcanza 41/px cerca de
   las singularidades; la integral de línea explota (28 567 vs tanque
   90). El costo del PRIMER FOTOGRAMA es 85.8 de 90 ⇒ derrota en 2
   pasos. Nivel 3 igual (gasto 63/fotograma).
2. **Geometría del nivel 2**: la recta A(110,600)→B(1160,140) pasa a
   11 px del agujero en (500,420), DENTRO del horizonte (30 px): la
   ruta por defecto es una trampa.
3. **Tanque/c calibrados para nivel 1**: nivel 1 pasa justo
   (99.65 < 100) porque su única masa es débil y está lejos; niveles
   2-3 (masas 1400–2000, rutas cercanas) quedan fuera de escala.
   Nota: el nivel 1 también muere, pero por radiación (bug 3).

El descuento real y la vista previa SÍ usan la misma fórmula (el gasto
real acumulado del nivel 1, 46.73, corresponde a la mitad de la ruta
recorrida al morir: consistente con 99.65). El problema no es la
unidad del descuento sino la magnitud del integrando.

### Bug 3 — radiación alta lejos de la nebulosa

| Nivel | ρ0 | σ | ∭ρdV centro | a 1σ | a 2σ | a 4σ | máx escudo | Tiempo a romper a 2σ |
|---|---|---|---|---|---|---|---|---|
| 1 | 0.02 | 110 | 2 213 u/s | 1 353 | **309** | 0.83 | 6 | **0.02 s** |
| 2 | 0.03 | 120 | 3 332 u/s | 2 034 | **462** | 1.88 | 5 | **0.01 s** |
| 3 | 0.035 | 130 | 2 548 u/s | 1 551 | **350** | 124.8 | 4.5 | **0.01 s** |

**Causa raíz:** las amplitudes ρ0 (0.02–0.035) multiplicadas por el
volumen del escudo ((4/3)πR³ ≈ 113 000) dan dosis de 2 200–3 300 u/s
contra máximos de escudo de 4.5–6: descalibrado por ~3 órdenes de
magnitud. A 2σ de distancia el escudo rompe en 10–20 ms; incluso a 4σ
(0.8–125 u/s) rompe en segundos. La dosis se acumula con DT fijo (no
depende de FPS) y la región de integración SÍ es la esfera del
escudo (verificado: a 4σ del nivel 3 el valor cae porque R=26); el
problema es puramente de escala entre ∭ρdV y radiacionMaxima.

### Bug 2 — audio activo tras morir/terminar (revisión de código)

Causas raíz en `src/presentation/audio.ts`:
1. `motor()` ajusta `motorGain` cada fotograma SOLO en VUELO/LAB;
   al morir nadie lo vuelve a 0 ⇒ el zumbido queda fijado en su
   último valor (~0.12) para siempre.
2. El `setInterval` de la alarma (creado una vez) nunca se limpia y
   `alarmaActiva` queda congelada en `true` si la muerte ocurre dentro
   de la zona inestable ⇒ beep infinito.
3. `finalizar()` usa `setTimeout` (400/900 ms) sin manejador
   cancelable.
4. No hay escucha de la máquina de estados: el audio depende de
   llamadas dispersas desde el frame loop.

---

## REQUISITOS DE CORRECCIÓN

### FR-1 — Modelo de costo acotado y calibrado (Bug 1)

- **US-1:** Como jugador, quiero que una ruta razonable sea completable.
  - AC1: `application/ruta.ts` (y solo ahí) aplica un CLAMP al
    gradiente que entra al costo: `min(‖∇f‖, maxGradiente)`.
    `maxGradiente` es configurable por nivel (JSON, default 0.2).
    El cálculo puro de `derivadas.ts` no se toca.
  - AC2: `c` (peso del gradiente) recalibrado a 0.3 y configurable por
    nivel (JSON `costo: {k, c, maxGradiente}`). Costo máximo posible
    por píxel: k + c·maxGradiente = 0.08/px.
  - AC3: Nivel 2: el agujero se reubica para que la recta A→B no
    cruce el horizonte (manteniendo el reto: la ruta recta pasa cerca
    de la zona inestable y conviene curvar).
  - AC4: La derrota se evalúa solo en VUELO y solo tras al menos un
    paso avanzado (ya garantizado por la máquina de estados; se
    añade verificación).
  - AC5: El consumo real por longitud de arco y la vista previa usan
    EL MISMO integrando con el clamp (mismas unidades). Prueba:
    completar la ruta por defecto en cada nivel ⇒ gasto real ≈
    vista previa (tolerancia relativa 5%).

### FR-2 — Rutas por defecto completables (Bug 1)

- **US-2:** Como jugador nuevo, quiero ganar con la ruta por defecto
  si no hay trampas.
  - AC1: Prueba de simulación: en los 3 niveles, ejecutando la ruta
    por defecto (recta A→B muestreada) el resultado es `ganado` con
    combustible restante > 20% del tanque y escudo restante > 30%.
  - AC2: Costo de la ruta por defecto < 60% del tanque en cada nivel.
  - AC3: Costo acumulado en t=0 es 0 (prueba).

### FR-3 — AudioManager único (Bug 2)

- **US-3:** Como jugador, quiero silencio total al morir/ganar/salir.
  - AC1: `presentation/audio.ts` se refactoriza a un AudioManager que
    mantiene TODAS las referencias (osciladores, gains, buffers,
    timers) y expone `alCambiarFase(fase, pausado)`:
    - VUELO/LAB: motor activo (oscilador ÚNICO continuo, volumen por
      velocidad), alarma según zona.
    - PAUSA: `ctx.suspend()`.
    - RESULTADO/MENÚ/BRIEFING: `detenerTodo()` (gains a 0, intervalos
      y timeouts cancelados, osciladores detenidos).
  - AC2: Ningún sonido futuro programado sin handle cancelable.
  - AC3: Audio solo tras primera interacción; mute respeta TODO
    sonido.
  - AC4: Prueba con un AudioContext falso (fake con contadores) que
    tras pasar a RESULTADO no queda ningún nodo activo
    (osciladores/gains arrancados = detenidos, timers = 0).

### FR-4 — Dosis de radiación calibrada (Bug 3)

- **US-4:** Como jugador, quiero que el escudo solo sufra cerca de la nube.
  - AC1: Dosis/s = `escalaDosis · ∭ρdV` con `escalaDosis` configurable
    por nivel (JSON). Calibración objetivo: centro ≈ 1.4–1.8 u/s,
    cruce del núcleo por la ruta más corta (≈2.3 s) consume 40–70%
    del escudo, borde (2σ) < 10%, 4σ < 1%.
  - AC2: ρ0 y σ se mantienen en el JSON; el dibujo de la nebulosa y
    el visor 3D usan el MISMO `radiacionInstantanea` (ya escalado)
    que la lógica.
  - AC3: Pruebas: (a) ρ constante ⇒ ∭ρdV = ρ(4/3)πR³ (ya existe en
    domain, no se toca); (b) la radiación instantánea decrece
    monótonamente al alejarse (0, 1σ, 2σ, 4σ); (c) a 4σ < 1% del
    centro; (d) dosis idéntica simulando 30 y 60 FPS (paso fijo).
  - AC4: El escudo no se desgasta (dosis ≈ 0) a 4σ o más de la nube.

### FR-5 — Regresión global

- AC1: Todas las pruebas existentes (78) pasan sin modificación;
  las nuevas de bugs elevan el total.
- AC2: Los 3 niveles: ruta por defecto completable, sin mensajes de
  derrota en el primer segundo, sin audio activo tras terminar, sin
  desgaste de escudo lejos de la nebulosa.
- AC3: La prueba de diagnóstico se convierte en prueba de regresión
  permanente (aserciones en lugar de solo logs).

## Fuera de alcance
- Cambiar domain/calculus, la arquitectura de capas, o el balance de
  masas de los niveles (salvo la reubicación del agujero del nivel 2).
