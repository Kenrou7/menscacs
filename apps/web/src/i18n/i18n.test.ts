import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, getLocale, interpolate, messages, parseLocale, setLocale, subscribe, t, translate } from './index';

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
    expect(getLocale()).toBe('es');
    expect(t('app.name')).toBe('Menscacs');
  });
  it('parseLocale ignora valores inválidos', () => {
    expect(parseLocale('en')).toBe('en');
    expect(parseLocale('es')).toBe('es');
    expect(parseLocale('fr')).toBe('es');
    expect(parseLocale(null)).toBe('es');
  });
  it('translate interpola parámetros y deja intactos los que faltan', () => {
    expect(translate('es', 'nav.play')).toBe('Jugar');
    expect(translate('en', 'nav.play')).toBe('Play');
  });
  it('interpolate reemplaza los parámetros y deja intactos los que faltan', () => {
    expect(interpolate('Hola {name} {otro}', { name: 'Ana' })).toBe('Hola Ana {otro}');
    expect(interpolate('Hola {n}', { n: 3 })).toBe('Hola 3');
    expect(interpolate('Hola {n}')).toBe('Hola {n}');
  });
  it('setLocale cambia el idioma y avisa a los suscriptores', () => {
    let calls = 0;
    const unsubscribe = subscribe(() => (calls += 1));
    setLocale('en');
    expect(getLocale()).toBe('en');
    expect(t('nav.play')).toBe('Play');
    expect(calls).toBe(1);
    unsubscribe();
    setLocale('es');
    expect(calls).toBe(1);
  });
});
