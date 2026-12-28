import { THEME_PREFERENCES, type ThemePreference } from '@menscacs/core';

export { THEME_PREFERENCES, type ThemePreference };
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'menscacs.theme';

/** Cualquier valor desconocido (o ausente) vale como "sistema". */
export function parseThemePreference(raw: string | null): ThemePreference {
  return raw === 'light' || raw === 'dark' ? raw : 'system';
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light';
  return preference;
}
