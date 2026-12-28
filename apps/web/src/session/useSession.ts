import { useSyncExternalStore } from 'react';
import { sessionStore, type SessionState } from './store';

export function useSession(): SessionState & { actions: typeof sessionStore } {
  const state = useSyncExternalStore(sessionStore.subscribe, sessionStore.getSnapshot);
  return { ...state, actions: sessionStore };
}
