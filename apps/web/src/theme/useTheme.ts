import { useSyncExternalStore } from 'react';
import { parseThemePreference, resolveTheme, THEME_STORAGE_KEY, type ThemePreference } from './theme';

const query = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function readStored(): ThemePreference {
  try {
    return parseThemePreference(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    // Sin acceso al almacenamiento (modo privado, bloqueo): se usa el tema del sistema.
    return 'system';
  }
}

let preference = readStored();

/** Refleja la preferencia en <html>; es lo mismo que hace el script inline de index.html. */
function apply(): void {
  const theme = resolveTheme(preference, query.matches);
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

export function setThemePreference(next: ThemePreference): void {
  preference = next;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Si no se puede guardar, el cambio igual vale hasta cerrar la página.
  }
  apply();
  listeners.forEach((listener) => listener());
}

// Con "sistema", acompaña en vivo los cambios del sistema operativo.
query.addEventListener('change', () => {
  if (preference === 'system') apply();
});

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme(): { preference: ThemePreference; setPreference: (p: ThemePreference) => void } {
  const current = useSyncExternalStore(subscribe, () => preference);
  return { preference: current, setPreference: setThemePreference };
}
