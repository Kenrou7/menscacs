export const SOUND_STORAGE_KEY = 'menscacs.sound';

/** Activado salvo que haya quedado guardado "off": cualquier otro valor (o ausente) vale como activado. */
export function parseSoundPreference(raw: string | null): boolean {
  return raw !== 'off';
}

function readStored(): boolean {
  // `window` no existe en los tests de Node (ahí `localStorage` ni siquiera funciona).
  if (typeof window === 'undefined') return true;
  try {
    return parseSoundPreference(localStorage.getItem(SOUND_STORAGE_KEY));
  } catch {
    // Sin almacenamiento (modo privado, bloqueo, tests de Node): sonido activado.
    return true;
  }
}

let enabled = readStored();
const listeners = new Set<() => void>();

export function isSoundEnabled(): boolean {
  return enabled;
}

export function setSoundEnabled(next: boolean): void {
  enabled = next;
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, next ? 'on' : 'off');
  } catch {
    // Si no se puede guardar, el cambio igual vale hasta cerrar la página.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeSound(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
