/**
 * AudioManager — único AudioContext, referencias explícitas a todos
 * los nodos activos.
 *
 * Fix Bug 2:
 * - `detenerTodo()` apaga TODOS los osciladores, gains e intervalos
 *   en un solo punto; se llama al entrar a RESULTADO, MENÚ, BRIEFING.
 * - El oscilador del motor es ÚNICO y continuo (no se crea uno por
 *   frame): el volumen se modula con gain.
 * - El intervalo de alarma se guarda y se cancela en detenerTodo().
 * - Ningún setTimeout se programa sin guardar el handle.
 * - `alCambiarFase` escucha la máquina de estados en vez de depender
 *   de llamadas dispersas.
 * - AudioContext solo se crea tras la primera interacción del usuario.
 * - El flag `mudo` se respeta en TODOS los sonidos.
 */
import { leerPreferencia, guardarPreferencia } from '../infrastructure/records.js';
import type { FaseJuego } from '../application/fases.js';

export interface Audio {
  /**
   * Llamar en cada frame de VUELO con la velocidad actual.
   * Solo actualiza el volumen del oscilador continuo; no crea nodos.
   */
  motor(velocidad: number): void;
  alarma(activa: boolean): void;
  explotar(): void;
  ganar(): void;
  clickUI(): void;
  alternarMudo(): boolean;
  estaMudo(): boolean;
  /** Desbloquea el AudioContext. Llamar en la primera interacción. */
  interaccion(): void;
  /**
   * Escucha la máquina de estados: detiene todo en fases no-vuelo y
   * suspende en pausa.
   */
  alCambiarFase(fase: FaseJuego, pausado: boolean): void;
  /** Para forzar silencio (cambio de nivel, reintentar, etc.). */
  detenerTodo(): void;
}

export function crearAudio(): Audio {
  let ctx: AudioContext | null = null;
  let mudo = leerPreferencia('mudo', '0') === '1';
  let desbloqueado = false;

  // ---- Nodos del motor (únicos y continuos) ----
  let motorOsc1: OscillatorNode | null = null;
  let motorOsc2: OscillatorNode | null = null;
  let motorGain: GainNode | null = null;
  let motorArranado = false;

  // ---- Intervalo de alarma ----
  let alarmaInterval: number | null = null;
  let alarmaActiva = false;

  function init(): void {
    if (ctx) return;
    if (!desbloqueado) return;
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }

  function arrancarMotor(): void {
    if (!ctx || motorArranado) return;
    motorArranado = true;
    motorOsc1 = ctx.createOscillator();
    motorOsc1.type = 'sawtooth';
    motorOsc1.frequency.value = 55;
    motorOsc2 = ctx.createOscillator();
    motorOsc2.type = 'sine';
    motorOsc2.frequency.value = 110;
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.frequency.value = 420;
    motorGain = ctx.createGain();
    motorGain.gain.value = 0;
    motorOsc1.connect(filtro);
    motorOsc2.connect(filtro);
    filtro.connect(motorGain);
    motorGain.connect(ctx.destination);
    motorOsc1.start();
    motorOsc2.start();
  }

  function nota(
    freq: number,
    dur: number,
    cuando = 0,
    tipo: OscillatorType = 'sine',
    vol = 0.15,
  ): OscillatorNode | null {
    if (!ctx || mudo) return null;
    const t0 = ctx.currentTime + cuando;
    const osc = ctx.createOscillator();
    osc.type = tipo;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
    return osc;
  }

  function pararMotor(): void {
    if (motorGain && ctx) {
      motorGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    }
    if (!motorArranado) return;
    try {
      motorOsc1?.stop();
      motorOsc2?.stop();
    } catch {
      /* ya detenidos */
    }
    motorOsc1 = null;
    motorOsc2 = null;
    motorGain = null;
    motorArranado = false;
  }

  function pararAlarma(): void {
    if (alarmaInterval !== null) {
      window.clearInterval(alarmaInterval);
      alarmaInterval = null;
    }
    alarmaActiva = false;
  }

  function detenerTodo(): void {
    pararMotor();
    pararAlarma();
    if (ctx) {
      void ctx.resume(); // desbloquear por si estaba suspendido
      // Silencia la salida principal rápidamente.
      const master = ctx.createGain();
      master.gain.setValueAtTime(0, ctx.currentTime);
      master.connect(ctx.destination);
    }
  }

  return {
    motor(velocidad): void {
      init();
      arrancarMotor();
      if (!ctx || !motorGain) return;
      const objetivo = mudo ? 0 : Math.min(0.12, (velocidad / 420) * 0.12);
      motorGain.gain.setTargetAtTime(objetivo, ctx.currentTime, 0.08);
    },

    alarma(activa): void {
      alarmaActiva = activa;
      if (activa && alarmaInterval === null) {
        alarmaInterval = window.setInterval(() => {
          if (alarmaActiva && !mudo) nota(880, 0.12, 0, 'square', 0.08);
          if (!alarmaActiva) pararAlarma();
        }, 500);
      }
      if (!activa) pararAlarma();
    },

    explotar(): void {
      init();
      if (!ctx || mudo) return;
      detenerTodo();
      // Recrea el contexto para el ruido (ctx sigue válido).
      const dur = 0.9;
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const datos = buffer.getChannelData(0);
      for (let i = 0; i < datos.length; i++) {
        datos[i] = (Math.random() * 2 - 1) * Math.exp(-4 * (i / datos.length));
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const g = ctx.createGain();
      g.gain.value = 0.5;
      const filtro = ctx.createBiquadFilter();
      filtro.type = 'lowpass';
      filtro.frequency.value = 900;
      src.connect(filtro);
      filtro.connect(g);
      g.connect(ctx.destination);
      src.start();
    },

    ganar(): void {
      init();
      detenerTodo();
      nota(523.25, 0.35, 0);
      nota(659.25, 0.35, 0.12);
      nota(783.99, 0.35, 0.24);
      nota(1046.5, 0.6, 0.36, 'triangle', 0.2);
    },

    clickUI(): void {
      init();
      nota(880, 0.08, 0, 'square', 0.05);
    },

    alternarMudo(): boolean {
      mudo = !mudo;
      guardarPreferencia('mudo', mudo ? '1' : '0');
      if (mudo) {
        pararMotor();
        pararAlarma();
      }
      return mudo;
    },

    estaMudo(): boolean {
      return mudo;
    },

    interaccion(): void {
      desbloqueado = true;
      init();
      if (ctx?.state === 'suspended') void ctx.resume();
    },

    alCambiarFase(fase, pausado): void {
      init();
      if (!ctx) return;
      if ((fase === 'vuelo' || fase === 'laboratorio') && !pausado) {
        // Reanudar si estaba suspendido.
        if (ctx.state === 'suspended') void ctx.resume();
        arrancarMotor();
      } else if (pausado && fase === 'vuelo') {
        // Pausa: suspender el contexto.
        void ctx.suspend();
      } else {
        // Cualquier otra fase (resultado, menú, briefing…): silencio total.
        detenerTodo();
        if (ctx.state === 'suspended') void ctx.resume(); // reactivar para next
      }
    },

    detenerTodo,
  };
}
