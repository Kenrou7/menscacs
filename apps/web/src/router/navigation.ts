import { useSyncExternalStore } from 'react';

const NAVIGATE_EVENT = 'menscacs:navigate';

function subscribe(listener: () => void): () => void {
  window.addEventListener('popstate', listener);
  window.addEventListener(NAVIGATE_EVENT, listener);
  return () => {
    window.removeEventListener('popstate', listener);
    window.removeEventListener(NAVIGATE_EVENT, listener);
  };
}

/** Ir a otra ruta sin recargar la página (History API). */
export function navigate(path: string): void {
  if (path !== window.location.pathname) window.history.pushState(null, '', path);
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

/** Pathname actual; el componente se vuelve a renderizar al navegar. */
export function usePathname(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname);
}
