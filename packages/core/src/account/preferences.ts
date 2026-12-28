import type { ParseResult } from './api';

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const LOCALES = ['es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

export interface Preferences {
  theme: ThemePreference;
  locale: Locale;
  sound: boolean;
}

/** Lo que el usuario guardó en el servidor: lo que falta sigue como esté en cada navegador. */
export type StoredPreferences = Partial<Preferences>;

const isOneOf = <T extends string>(options: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (options as readonly string[]).includes(value);

/** Objeto parcial; una clave desconocida o un valor inválido invalidan todo el pedido. */
export function validatePreferences(raw: unknown): ParseResult<StoredPreferences> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, error: 'invalid_preferences' };
  const value: StoredPreferences = {};
  for (const [key, item] of Object.entries(raw)) {
    if (key === 'theme' && isOneOf(THEME_PREFERENCES, item)) value.theme = item;
    else if (key === 'locale' && isOneOf(LOCALES, item)) value.locale = item;
    else if (key === 'sound' && typeof item === 'boolean') value.sound = item;
    else return { ok: false, error: 'invalid_preferences' };
  }
  return { ok: true, value };
}
