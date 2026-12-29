import type { SoundKind } from './events';
import { isSoundEnabled } from './preference';

/** Una nota: cuándo arranca y cuánto dura (en segundos), con su forma de onda y volumen. */
export interface Tone {
  frequency: number;
  start: number;
  duration: number;
  type: OscillatorType;
  gain: number;
}

/** Los sonidos son datos: cada uno dura menos de 400 ms y se distingue de los otros por altura y ritmo. */
export const RECIPES: Record<SoundKind, readonly Tone[]> = {
  move: [{ frequency: 520, start: 0, duration: 0.09, type: 'triangle', gain: 0.25 }],
  capture: [
    { frequency: 200, start: 0, duration: 0.14, type: 'square', gain: 0.18 },
    { frequency: 340, start: 0, duration: 0.1, type: 'triangle', gain: 0.25 },
  ],
  check: [
    { frequency: 660, start: 0, duration: 0.1, type: 'triangle', gain: 0.25 },
    { frequency: 880, start: 0.1, duration: 0.14, type: 'triangle', gain: 0.25 },
  ],
  lowTime: [
    { frequency: 1000, start: 0, duration: 0.07, type: 'sine', gain: 0.3 },
    { frequency: 1000, start: 0.14, duration: 0.07, type: 'sine', gain: 0.3 },
  ],
  end: [
    { frequency: 523, start: 0, duration: 0.11, type: 'sine', gain: 0.3 },
    { frequency: 392, start: 0.11, duration: 0.11, type: 'sine', gain: 0.3 },
    { frequency: 330, start: 0.22, duration: 0.16, type: 'sine', gain: 0.3 },
  ],
};

/** Lo que dura una receta entera, en segundos. */
export const recipeDuration = (tones: readonly Tone[]): number => Math.max(...tones.map((tone) => tone.start + tone.duration));

const ATTACK_S = 0.005;
/** Piso de la caída exponencial: no admite 0. */
const SILENCE = 0.0001;

let context: AudioContext | null = null;
let warned = false;

function warnOnce(reason: unknown): void {
  if (warned) return;
  warned = true;
  console.warn('sonido: no se puede reproducir audio en este navegador', reason);
}

function audioContext(): AudioContext | null {
  if (context) return context;
  const Ctor = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) {
    warnOnce('Web Audio no existe');
    return null;
  }
  context = new Ctor();
  return context;
}

function schedule(ctx: AudioContext, tones: readonly Tone[]): void {
  const origin = ctx.currentTime;
  for (const tone of tones) {
    const at = origin + tone.start;
    const end = at + tone.duration;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = tone.type;
    oscillator.frequency.setValueAtTime(tone.frequency, at);
    // Envolvente corta: sube casi al instante y cae rápido, así no hay clics ni cortes bruscos.
    envelope.gain.setValueAtTime(SILENCE, at);
    envelope.gain.exponentialRampToValueAtTime(tone.gain, at + ATTACK_S);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, end);
    oscillator.connect(envelope).connect(ctx.destination);
    oscillator.start(at);
    oscillator.stop(end + 0.02);
  }
}

/** Reproduce un sonido si están activados; si el navegador no puede, avisa una vez por consola y sigue. */
export function playSound(kind: SoundKind): void {
  if (!isSoundEnabled()) return;
  try {
    const ctx = audioContext();
    if (!ctx) return;
    // El navegador deja el audio suspendido hasta que la persona interactúa con la página.
    if (ctx.state === 'suspended') void ctx.resume().catch(warnOnce);
    schedule(ctx, RECIPES[kind]);
  } catch (error) {
    warnOnce(error);
  }
}
