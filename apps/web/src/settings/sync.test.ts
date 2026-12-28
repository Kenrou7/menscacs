import { describe, expect, it, vi } from 'vitest';
import type { SessionInfo, StoredPreferences } from '@menscacs/core';
import type { ApiResult } from '../session/api';
import type { SessionState } from '../session/store';
import { applyStoredPreferences, createPreferenceSync, type PreferenceSession } from './sync';

const elo = { bullet: 1200, blitz: 1200, rapid: 1200, classical: 1200, correspondence: 1200 };

function info(username: string | null, preferences: StoredPreferences): SessionInfo {
  return { user: { username, elo, declaredElo: {}, preferences }, googleEnabled: true, testLoginEnabled: true };
}

function setup(initial: SessionState) {
  let state = initial;
  const listeners = new Set<() => void>();
  const set = (next: SessionState): void => {
    state = next;
    listeners.forEach((listener) => listener());
  };
  const saveSettings = vi.fn<PreferenceSession['saveSettings']>();
  const session: PreferenceSession = {
    getSnapshot: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    saveSettings,
  };
  const targets = { theme: vi.fn(), locale: vi.fn(), sound: vi.fn() };
  const sync = createPreferenceSync(session, targets);
  return { set, saveSettings, targets, sync };
}

const ready = (value: SessionInfo): SessionState => ({ status: 'ready', info: value });
const ok = (value: SessionInfo): ApiResult<SessionInfo> => ({ ok: true, value });

describe('applyStoredPreferences', () => {
  it('aplica solo lo guardado', () => {
    const { targets } = setup({ status: 'loading' });
    applyStoredPreferences({ theme: 'dark', sound: false }, targets);
    expect(targets.theme).toHaveBeenCalledWith('dark');
    expect(targets.sound).toHaveBeenCalledWith(false);
    expect(targets.locale).not.toHaveBeenCalled();
  });
});

describe('sincronización con la cuenta', () => {
  it('al quedar lista una sesión con nombre aplica lo que guardó el servidor', () => {
    const { set, targets, sync } = setup({ status: 'loading' });
    sync.connect();
    expect(targets.theme).not.toHaveBeenCalled();
    set(ready(info('Pepe', { theme: 'dark', locale: 'en' })));
    expect(targets.theme).toHaveBeenCalledWith('dark');
    expect(targets.locale).toHaveBeenCalledWith('en');
    expect(targets.sound).not.toHaveBeenCalled();
  });

  it('sin sesión o sin nombre no aplica nada', () => {
    const { set, targets, sync } = setup({ status: 'loading' });
    sync.connect();
    set(ready({ user: null, googleEnabled: true, testLoginEnabled: true }));
    set(ready(info(null, { theme: 'dark' })));
    expect(targets.theme).not.toHaveBeenCalled();
  });

  it('no vuelve a aplicar lo mismo ni pisa un cambio local cuando la sesión se actualiza', async () => {
    const { set, saveSettings, targets, sync } = setup({ status: 'loading' });
    sync.connect();
    set(ready(info('Pepe', { theme: 'dark' })));
    saveSettings.mockResolvedValue({ ok: false, error: 'unexpected' });
    await sync.change({ theme: 'light' });
    targets.theme.mockClear();
    // Otra actualización de la sesión (por ejemplo, guardar el Elo) con el mismo tema guardado.
    set(ready(info('Pepe', { theme: 'dark' })));
    expect(targets.theme).not.toHaveBeenCalled();
  });

  it('al volver a ingresar se aplica de nuevo lo del servidor', () => {
    const { set, targets, sync } = setup({ status: 'loading' });
    sync.connect();
    set(ready(info('Pepe', { theme: 'dark' })));
    set(ready({ user: null, googleEnabled: true, testLoginEnabled: true }));
    targets.theme.mockClear();
    set(ready(info('Pepe', { theme: 'dark' })));
    expect(targets.theme).toHaveBeenCalledWith('dark');
  });

  it('un cambio con sesión se aplica al instante y se manda solo esa clave', async () => {
    const { set, saveSettings, targets, sync } = setup(ready(info('Pepe', {})));
    saveSettings.mockImplementation(async (body) => {
      const next = info('Pepe', body.preferences ?? {});
      set(ready(next));
      return ok(next);
    });
    sync.connect();
    const promise = sync.change({ sound: false });
    expect(targets.sound).toHaveBeenCalledWith(false);
    expect(await promise).toEqual({ saved: true });
    expect(saveSettings).toHaveBeenCalledWith({ preferences: { sound: false } });
    // La respuesta del servidor coincide con lo local: no se vuelve a aplicar.
    expect(targets.sound).toHaveBeenCalledTimes(1);
  });

  it('un cambio sin sesión es solo local', async () => {
    const { saveSettings, targets, sync } = setup(ready({ user: null, googleEnabled: true, testLoginEnabled: true }));
    expect(await sync.change({ locale: 'en' })).toEqual({ saved: false });
    expect(targets.locale).toHaveBeenCalledWith('en');
    expect(saveSettings).not.toHaveBeenCalled();
  });

  it('si el servidor no guarda, el cambio local queda y se informa el error', async () => {
    const { saveSettings, targets, sync } = setup(ready(info('Pepe', {})));
    saveSettings.mockResolvedValue({ ok: false, error: 'unauthorized' });
    expect(await sync.change({ theme: 'dark' })).toEqual({ saved: false, error: 'unauthorized' });
    expect(targets.theme).toHaveBeenCalledWith('dark');
  });
});
