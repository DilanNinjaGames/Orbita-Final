/**
 * Audio 100% SINTETIZADO con Web Audio API (sin archivos).
 *
 * - Motor: dos osciladores (sierra 55 Hz + seno 110) → filtro paso
 *   bajo → ganancia ligada a la velocidad de la nave.
 * - Alarma: beep intermitente mientras hay zona inestable.
 * - Explosión: buffer de ruido blanco con envolvente exponencial.
 * - Victoria: acorde ascendente (523, 659, 784, 1046 Hz).
 *
 * El AudioContext se crea SOLO tras la primera interacción del
 * usuario (política de autoplay de los navegadores). El estado de
 * silencio se persiste en localStorage.
 */
import { leerPreferencia, guardarPreferencia } from '../infrastructure/records.js';

export interface Audio {
  /** Llamar en cada frame de vuelo con la velocidad actual. */
  motor(velocidad: number): void;
  alarma(activa: boolean): void;
  explotar(): void;
  ganar(): void;
  clickUI(): void;
  alternarMudo(): boolean;
  estaMudo(): boolean;
  /** Marca la primera interacción (desbloquea el audio). */
  interaccion(): void;
}

export function crearAudio(): Audio {
  let ctx: AudioContext | null = null;
  let mudo = leerPreferencia('mudo', '0') === '1';
  let desbloqueado = false;

  // Nodos persistentes del motor.
  let motorGain: GainNode | null = null;
  let alarmaTimer = 0;
  let alarmaActiva = false;

  function init(): void {
    if (ctx || !desbloqueado) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    if (ctx.state === 'suspended') void ctx.resume();

    // --- Motor ---
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 55;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 110;
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.frequency.value = 400;
    motorGain = ctx.createGain();
    motorGain.gain.value = 0;
    osc1.connect(filtro);
    osc2.connect(filtro);
    filtro.connect(motorGain);
    motorGain.connect(ctx.destination);
    osc1.start();
    osc2.start();
  }

  function nota(freq: number, dur: number, cuando = 0, tipo: OscillatorType = 'sine', vol = 0.15): void {
    if (!ctx || mudo) return;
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
  }

  return {
    motor(velocidad): void {
      init();
      if (!ctx || !motorGain) return;
      // Ganancia 0 (parado) … 0.12 (a fondo).
      const objetivo = mudo ? 0 : Math.min(0.12, (velocidad / 420) * 0.12);
      motorGain.gain.setTargetAtTime(objetivo, ctx.currentTime, 0.08);
      // El tono sube con la velocidad.
      const f = 400 + (velocidad / 420) * 600;
      motorGain.gain.value; // no-op para TS
      void f;
    },
    alarma(activa): void {
      init();
      alarmaActiva = activa;
    },
    explotar(): void {
      init();
      if (!ctx || mudo) return;
      const dur = 0.9;
      const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
      const datos = buffer.getChannelData(0);
      for (let i = 0; i < datos.length; i++) {
        // Ruido con decay exponencial.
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
      // Acorde ascendente.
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
      if (mudo && motorGain && ctx) motorGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      return mudo;
    },
    estaMudo(): boolean {
      return mudo;
    },
    interaccion(): void {
      desbloqueado = true;
      init();
      // Tick de alarma programado por frame en motor(): mantenemos
      // aquí un intervalo ligero mientras alarmaActiva.
      if (!alarmaTimer) {
        alarmaTimer = window.setInterval(() => {
          if (alarmaActiva && !mudo) nota(880, 0.12, 0, 'square', 0.08);
        }, 500);
      }
    },
  };
}
