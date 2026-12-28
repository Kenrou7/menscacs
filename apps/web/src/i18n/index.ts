import { useMemo, useSyncExternalStore } from 'react';
import { en } from './en';
import { es } from './es';

export type Locale = 'es' | 'en';
export type MessageKey = keyof typeof es;
export type TranslateParams = Record<string, string | number>;

export const messages: Record<Locale, Record<MessageKey, string>> = { es, en };
export const LOCALES: readonly Locale[] = ['es', 'en'];
export const LOCALE_STORAGE_KEY = 'menscacs.locale';

/** Español argentino por defecto, sin importar el idioma del navegador. */
export const DEFAULT_LOCALE: Locale = 'es';

/** Cualquier valor desconocido (o ausente) vale como el idioma por defecto. */
export function parseLocale(raw: string | null): Locale {
  return raw === 'en' || raw === 'es' ? raw : DEFAULT_LOCALE;
}

/** Reemplaza los `{nombre}` por los parámetros dados; los que faltan quedan tal cual. */
export function interpolate(text: string, params?: TranslateParams): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => String(params[name] ?? whole));
}

export function translate(locale: Locale, key: MessageKey, params?: TranslateParams): string {
  return interpolate(messages[locale][key], params);
}

function readStored(): Locale {
  try {
    // `window` no existe en los tests de Node; ahí rige el idioma por defecto.
    return parseLocale(typeof window === 'undefined' ? null : window.localStorage.getItem(LOCALE_STORAGE_KEY));
  } catch {
    // Sin almacenamiento (modo privado o bloqueo): idioma por defecto.
    return DEFAULT_LOCALE;
  }
}

let current: Locale = readStored();
const listeners = new Set<() => void>();

function syncDocument(): void {
  if (typeof document !== 'undefined') document.documentElement.lang = current;
}
syncDocument();

export function getLocale(): Locale {
  return current;
}

export function setLocale(locale: Locale): void {
  current = locale;
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Si no se puede guardar, el cambio igual vale hasta cerrar la página.
  }
  syncDocument();
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function t(key: MessageKey, params?: TranslateParams): string {
  return translate(current, key, params);
}

/** Hook que vuelve a renderizar al cambiar el idioma, sin recargar la página. */
export function useI18n(): {
  t: (key: MessageKey, params?: TranslateParams) => string;
  locale: Locale;
  setLocale: (locale: Locale) => void;
} {
  const locale = useSyncExternalStore(subscribe, getLocale);
  return useMemo(
    () => ({ t: (key, params) => translate(locale, key, params), locale, setLocale }),
    [locale],
  );
}
