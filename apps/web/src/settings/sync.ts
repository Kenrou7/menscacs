import type { SessionInfo, SettingsRequest, StoredPreferences } from '@menscacs/core';
import type { ApiError, ApiResult } from '../session/api';
import type { SessionState } from '../session/store';

/** Cómo se aplica cada preferencia en este navegador (tema, idioma y sonido). */
export interface PreferenceTargets {
  theme: (value: NonNullable<StoredPreferences['theme']>) => void;
  locale: (value: NonNullable<StoredPreferences['locale']>) => void;
  sound: (value: boolean) => void;
}

/** Lo que la sincronización necesita de la sesión; así se prueba sin React ni red. */
export interface PreferenceSession {
  getSnapshot: () => SessionState;
  subscribe: (listener: () => void) => () => void;
  saveSettings: (body: SettingsRequest) => Promise<ApiResult<SessionInfo>>;
}

/** Aplica solo lo que el servidor tiene guardado; el resto queda como esté en el navegador. */
export function applyStoredPreferences(stored: StoredPreferences, targets: PreferenceTargets): void {
  if (stored.theme !== undefined) targets.theme(stored.theme);
  if (stored.locale !== undefined) targets.locale(stored.locale);
  if (stored.sound !== undefined) targets.sound(stored.sound);
}

/** Las preferencias del servidor solo existen con sesión de un usuario que ya eligió nombre. */
function storedFor(state: SessionState): StoredPreferences | null {
  if (state.status !== 'ready') return null;
  const user = state.info.user;
  return user?.username ? user.preferences : null;
}

/** `saved` es false sin sesión (solo local) o si el servidor no lo guardó; en ese caso `error` dice por qué. */
export interface ChangeResult {
  saved: boolean;
  error?: ApiError;
}

/**
 * Mantiene las preferencias del navegador y las de la cuenta en el mismo lugar:
 * al quedar lista una sesión con nombre gana lo del servidor; los cambios del usuario
 * se aplican al instante y, con sesión, se mandan al servidor.
 */
export function createPreferenceSync(session: PreferenceSession, targets: PreferenceTargets) {
  // Lo último que se aplicó del servidor, para no pisar cambios locales en cada actualización de la sesión.
  let applied: string | null = null;
  let pending = 0;

  function onSession(): void {
    const stored = storedFor(session.getSnapshot());
    const key = stored === null ? null : JSON.stringify(stored);
    // Mientras hay un guardado en curso, la respuesta del servidor puede ir atrasada respecto de lo que se ve.
    if (key === applied || pending > 0) return;
    applied = key;
    if (stored !== null) applyStoredPreferences(stored, targets);
  }

  return {
    /** Empieza a seguir la sesión (la primera suscripción también la carga). Devuelve cómo dejar de seguirla. */
    connect(): () => void {
      const unsubscribe = session.subscribe(onSession);
      onSession();
      return unsubscribe;
    },

    /** Cambia una o más preferencias: local al instante y, con sesión, también en el servidor. */
    async change(change: StoredPreferences): Promise<ChangeResult> {
      applyStoredPreferences(change, targets);
      if (storedFor(session.getSnapshot()) === null) return { saved: false };
      pending += 1;
      const result = await session.saveSettings({ preferences: change });
      pending -= 1;
      if (pending === 0) {
        // Ya está todo guardado: lo del servidor coincide con lo local y no hay nada que volver a aplicar.
        const stored = storedFor(session.getSnapshot());
        applied = stored === null ? null : JSON.stringify(stored);
      }
      return result.ok ? { saved: true } : { saved: false, error: result.error };
    },
  };
}
