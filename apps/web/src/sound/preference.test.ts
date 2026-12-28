import { afterEach, describe, expect, it, vi } from 'vitest';
import { isSoundEnabled, parseSoundPreference, setSoundEnabled, subscribeSound } from './preference';

describe('parseSoundPreference', () => {
  it('solo "off" lo apaga', () => {
    expect(parseSoundPreference('off')).toBe(false);
    for (const raw of ['on', null, '', 'basura']) expect(parseSoundPreference(raw)).toBe(true);
  });
});

describe('preferencia de sonido', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('cambia, avisa a los suscriptores y se guarda en el navegador', () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', { setItem: (k: string, v: string) => storage.set(k, v), getItem: (k: string) => storage.get(k) ?? null });
    const listener = vi.fn();
    const unsubscribe = subscribeSound(listener);
    setSoundEnabled(false);
    expect(isSoundEnabled()).toBe(false);
    expect(storage.get('menscacs.sound')).toBe('off');
    setSoundEnabled(true);
    expect(storage.get('menscacs.sound')).toBe('on');
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    setSoundEnabled(true);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('si el almacenamiento falla, el cambio igual vale', () => {
    vi.stubGlobal('localStorage', {
      setItem: () => {
        throw new Error('bloqueado');
      },
    });
    setSoundEnabled(false);
    expect(isSoundEnabled()).toBe(false);
    setSoundEnabled(true);
  });
});
