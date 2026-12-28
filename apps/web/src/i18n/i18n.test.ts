import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, messages, setLocale, t } from './index';

describe('i18n', () => {
  it('es y en tienen exactamente las mismas claves', () => {
    expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages.es).sort());
  });
  it('ninguna traducción está vacía', () => {
    for (const locale of Object.values(messages)) {
      for (const value of Object.values(locale)) expect(value.trim()).not.toBe('');
    }
  });
  it('el idioma por defecto es español', () => {
    expect(DEFAULT_LOCALE).toBe('es');
    setLocale('es');
    expect(t('app.name')).toBe('Menscacs');
  });
});
