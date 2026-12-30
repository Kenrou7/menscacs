/** Lo que el navegador de rutas necesita del entorno (así la lógica se prueba sin DOM). */
export interface NavigatorHost {
  /** Ruta actual con su query (`/play?x=1`). */
  location(): string;
  pushState(path: string): void;
  /** Avisa a quienes dependen de la ruta que cambió. */
  notify(): void;
}

export interface NavigateOptions {
  /** Navega aunque haya un guard activo (para cuando ya se confirmó la salida). */
  force?: boolean;
}

export interface Navigator {
  navigate(path: string, options?: NavigateOptions): void;
  /**
   * Mientras haya un guard, ninguna navegación interna ni el atrás/adelante cambian de página:
   * en su lugar se llama a `onBlocked` con el destino. Devuelve la función que lo libera.
   */
  block(onBlocked: (to: string) => void): () => void;
  /** Para el evento `popstate` del navegador, que ya cambió la URL. */
  popstate(): void;
}

/** Router sin DOM: un guard opcional que frena la navegación interna y el atrás/adelante. */
export function createNavigator(host: NavigatorHost): Navigator {
  let guard: ((to: string) => void) | null = null;
  // La última ruta a la que se llegó sin que nadie la frenara: a ella se vuelve cuando se frena un "atrás".
  let current = host.location();

  return {
    navigate(path, { force = false } = {}) {
      if (guard && !force) return guard(path);
      if (path !== host.location()) host.pushState(path);
      current = host.location();
      host.notify();
    },

    block(onBlocked) {
      guard = onBlocked;
      return () => {
        // Solo suelta su propio guard: uno más nuevo no se pisa.
        if (guard === onBlocked) guard = null;
      };
    },

    popstate() {
      const destination = host.location();
      if (guard && destination !== current) {
        // El navegador ya cambió la URL: se la devuelve antes de avisar, sin que nadie llegue a verla.
        host.pushState(current);
        guard(destination);
        return;
      }
      current = destination;
      host.notify();
    },
  };
}
