import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SoundKind } from './events';

const KINDS: SoundKind[] = ['move', 'capture', 'check', 'lowTime', 'end'];

/** Audio falso: cuenta los osciladores que se arrancan. */
function fakeAudio() {
  const started: number[] = [];
  const param = () => ({ setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  class FakeContext {
    state = 'running';
    currentTime = 0;
    destination = {};
    createOscillator() {
      return {
        type: '',
        frequency: param(),
        connect: (next: unknown) => next,
        start: (at: number) => started.push(at),
        stop: vi.fn(),
      };
    }
    createGain() {
      return { gain: param(), connect: (next: unknown) => next };
    }
  }
  return { FakeContext, started };
}

describe('recetas', () => {
  it('son cortas y distintas entre sí', async () => {
    const { RECIPES, recipeDuration } = await import('./synth');
    for (const kind of KINDS) expect(recipeDuration(RECIPES[kind])).toBeLessThan(0.4);
    const shapes = KINDS.map((kind) => JSON.stringify(RECIPES[kind]));
    expect(new Set(shapes).size).toBe(KINDS.length);
  });
});

describe('playSound', () => {
  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('toca una nota por cada nota de la receta', async () => {
    const { FakeContext, started } = fakeAudio();
    vi.stubGlobal('AudioContext', FakeContext);
    const { playSound, RECIPES } = await import('./synth');
    playSound('end');
    expect(started).toHaveLength(RECIPES.end.length);
  });

  it('en silencio no crea ni usa el audio', async () => {
    const { FakeContext, started } = fakeAudio();
    vi.stubGlobal('AudioContext', FakeContext);
    vi.stubGlobal('localStorage', { setItem: vi.fn(), getItem: () => null });
    const { setSoundEnabled } = await import('./preference');
    setSoundEnabled(false);
    const { playSound } = await import('./synth');
    playSound('move');
    expect(started).toHaveLength(0);
  });

  it('sin Web Audio no hace nada y avisa una sola vez', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { playSound } = await import('./synth');
    playSound('move');
    playSound('check');
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
