import { en } from './en';
import { es } from './es';

export type Locale = 'es' | 'en';
export type MessageKey = keyof typeof es;

export const messages: Record<Locale, Record<MessageKey, string>> = { es, en };

/** Español argentino por defecto, sin importar el idioma del navegador. */
export const DEFAULT_LOCALE: Locale = 'es';

let current: Locale = DEFAULT_LOCALE;

export function setLocale(locale: Locale): void {
  current = locale;
}

export function t(key: MessageKey): string {
  return messages[current][key];
}
