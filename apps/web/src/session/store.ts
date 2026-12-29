import type { SessionInfo, SettingsRequest, UsernameRequest } from '@menscacs/core';
import * as api from './api';

export type SessionState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; info: SessionInfo };

/** Estado de la sesión compartido por toda la app; carga al primer suscriptor. */
export function createSessionStore(fetchFn: api.FetchFn) {
  let state: SessionState = { status: 'loading' };
  let started = false;
  const listeners = new Set<() => void>();

  function set(next: SessionState): void {
    state = next;
    listeners.forEach((listener) => listener());
  }

  async function refresh(): Promise<void> {
    const result = await api.fetchSession(fetchFn);
    set(result.ok ? { status: 'ready', info: result.value } : { status: 'error' });
  }

  /** Aplica el resultado de una acción que devuelve la sesión nueva. */
  async function adopt(result: Promise<api.ApiResult<SessionInfo>>): Promise<api.ApiResult<SessionInfo>> {
    const outcome = await result;
    if (outcome.ok) set({ status: 'ready', info: outcome.value });
    return outcome;
  }

  return {
    getSnapshot: (): SessionState => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      if (!started) {
        started = true;
        void refresh();
      }
      return () => listeners.delete(listener);
    },
    refresh,
    chooseUsername: (body: UsernameRequest) => adopt(api.chooseUsername(fetchFn, body)),
    saveSettings: (body: SettingsRequest) => adopt(api.saveSettings(fetchFn, body)),
    testLogin: (name?: string) => adopt(api.testLogin(fetchFn, name)),
    async logout(): Promise<api.ApiResult<{ ok: true }>> {
      const result = await api.logout(fetchFn);
      await refresh();
      return result;
    },
    /** Borra la cuenta; si sale bien, la sesión pasa a ser la de alguien sin ingresar. */
    async deleteAccount(): Promise<api.ApiResult<{ ok: true }>> {
      const result = await api.deleteAccount(fetchFn);
      if (result.ok) await refresh();
      return result;
    },
  };
}

export const sessionStore = createSessionStore(api.browserFetch);
