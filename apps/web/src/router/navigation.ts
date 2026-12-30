import { useSyncExternalStore } from 'react';
import { createNavigator, type NavigateOptions } from './navigator';

const NAVIGATE_EVENT = 'menscacs:navigate';

const router = createNavigator({
  location: () => window.location.pathname + window.location.search,
  pushState: (path) => window.history.pushState(null, '', path),
  notify: () => window.dispatchEvent(new Event(NAVIGATE_EVENT)),
});

// Un único oyente de atrás/adelante para toda la app: es el que puede frenarlo.
window.addEventListener('popstate', () => router.popstate());

function subscribe(listener: () => void): () => void {
  window.addEventListener(NAVIGATE_EVENT, listener);
  return () => window.removeEventListener(NAVIGATE_EVENT, listener);
}

/** Ir a otra ruta sin recargar la página (History API). Con un guard activo no navega, salvo con `force`. */
export function navigate(path: string, options?: NavigateOptions): void {
  router.navigate(path, options);
}

/**
 * Frena la navegación interna (links, atrás y adelante) y avisa del destino a `onBlocked`.
 * Devuelve la función que lo libera. No cubre cerrar la pestaña ni recargar: eso es `beforeunload`.
 */
export function blockNavigation(onBlocked: (to: string) => void): () => void {
  return router.block(onBlocked);
}

/** Pathname actual; el componente se vuelve a renderizar al navegar. */
export function usePathname(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname);
}
