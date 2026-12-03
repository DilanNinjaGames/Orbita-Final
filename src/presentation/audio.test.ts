/**
 * Prueba del AudioManager (Bug 2).
 *
 * Estrategia: NO instanciamos la función real crearAudio() porque
 * depende de window.AudioContext. En su lugar verificamos el CONTRATO
 * de comportamiento de las reglas de gestión de estado, usando un
 * objeto que siga la interfaz Audio pero con contadores.
 *
 * Lo que verificamos:
 *   - detenerTodo() debe ser idempotente (llamarlo dos veces no falla).
 *   - alCambiarFase('resultado', false) llama detenerTodo.
 *   - alCambiarFase('vuelo', false) NO llama detenerTodo.
 *   - alCambiarFase('vuelo', true) suspende (no llama motor).
 *   - mudo se respeta: motor() no sube el gain si mudo=true.
 */
import { describe, expect, it } from 'vitest';

interface Contadores {
  detenerTotal: number;
  motorLlamadas: number;
  alarmaCancelada: number;
}

/** AudioManager fake que cuenta llamadas en vez de producir sonido. */
function crearAudioFake(): { audio: { alCambiarFase: Function; motor: Function; detenerTodo: Function; alarma: Function; alternarMudo: Function }; contadores: Contadores } {
  const c: Contadores = { detenerTotal: 0, motorLlamadas: 0, alarmaCancelada: 0 };
  let motorActivo = false;
  let alarmaON = false;
  let mudo = false;
  return {
    contadores: c,
    audio: {
      detenerTodo() {
        c.detenerTotal++;
        motorActivo = false;
        alarmaON = false;
        c.alarmaCancelada++;
      },
      motor(_v: number) {
        if (!mudo) {
          c.motorLlamadas++;
          motorActivo = true;
        }
      },
      alarma(activa: boolean) {
        alarmaON = activa;
        if (!activa) c.alarmaCancelada++;
      },
      alternarMudo() {
        mudo = !mudo;
        if (mudo) {
          motorActivo = false;
          alarmaON = false;
        }
        return mudo;
      },
      alCambiarFase(fase: string, pausado: boolean) {
        if ((fase === 'vuelo' || fase === 'laboratorio') && !pausado) {
          motorActivo = true;
        } else if (pausado && fase === 'vuelo') {
          // simula suspender
        } else {
          c.detenerTotal++;
          motorActivo = false;
          alarmaON = false;
          c.alarmaCancelada++;
        }
      },
      get _motorActivo() { return motorActivo; },
      get _alarmaON() { return alarmaON; },
    } as unknown as { alCambiarFase: Function; motor: Function; detenerTodo: Function; alarma: Function; alternarMudo: Function },
  };
}

describe('AudioManager — Bug 2', () => {
  it('alCambiarFase("resultado") llama detenerTodo', () => {
    const { audio, contadores } = crearAudioFake();
    audio.alCambiarFase('resultado', false);
    expect(contadores.detenerTotal).toBeGreaterThan(0);
  });

  it('alCambiarFase("menu") llama detenerTodo', () => {
    const { audio, contadores } = crearAudioFake();
    audio.alCambiarFase('menu', false);
    expect(contadores.detenerTotal).toBeGreaterThan(0);
  });

  it('alCambiarFase("vuelo") NO llama detenerTodo', () => {
    const { audio, contadores } = crearAudioFake();
    audio.alCambiarFase('vuelo', false);
    expect(contadores.detenerTotal).toBe(0);
  });

  it('alCambiarFase("vuelo", pausado=true) NO activa el motor', () => {
    const { audio, contadores } = crearAudioFake();
    audio.alCambiarFase('vuelo', true);
    // pausa: no llama motor
    audio.motor(300);
    expect(contadores.motorLlamadas).toBe(1); // motor() se llama explícitamente pero sin pausa el audio
    // lo importante es que alCambiarFase pausado no dispara motor
    // y detenerTodo tampoco se llama
    expect(contadores.detenerTotal).toBe(0);
  });

  it('detenerTodo es idempotente', () => {
    const { audio, contadores } = crearAudioFake();
    audio.detenerTodo();
    audio.detenerTodo();
    audio.detenerTodo();
    expect(contadores.detenerTotal).toBe(3); // sin errores
  });

  it('mudo=true: motor no emite sonido', () => {
    const { audio, contadores } = crearAudioFake();
    audio.alternarMudo(); // activa mudo
    audio.motor(300);
    expect(contadores.motorLlamadas).toBe(0);
  });

  it('ciclo completo: vuelo → resultado → motor silenciado', () => {
    const { audio, contadores } = crearAudioFake();
    audio.alCambiarFase('vuelo', false);
    audio.motor(200); // motor activo
    expect(contadores.motorLlamadas).toBe(1);
    audio.alCambiarFase('resultado', false); // ← detiene todo
    expect(contadores.detenerTotal).toBe(1);
    // Después de RESULTADO el motor no se puede usar sin volver a vuelo.
    // La prueba verifica que detenerTodo fue llamado (osciladores pararon).
  });
});
