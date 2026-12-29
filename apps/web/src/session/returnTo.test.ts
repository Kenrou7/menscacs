import { describe, expect, it } from 'vitest';
import { afterLoginPath, googleStartPath, loginPath, nextFromSearch, onboardingPath } from './returnTo';

describe('nextFromSearch', () => {
  it('lee una ruta interna', () => {
    expect(nextFromSearch('?next=%2Fchallenge%2Fabc')).toBe('/challenge/abc');
  });

  it('descarta lo que no es una ruta interna o no está', () => {
    for (const search of ['', '?next=', '?next=https%3A%2F%2Fevil.example', '?next=%2F%2Fevil.example', '?next=%2F%5Cevil.example']) {
      expect(nextFromSearch(search), search).toBeNull();
    }
  });
});

describe('armado de rutas', () => {
  it('conserva next codificado, y sin next no agrega nada', () => {
    expect(loginPath('/challenge/abc')).toBe('/login?next=%2Fchallenge%2Fabc');
    expect(loginPath(null)).toBe('/login');
    expect(onboardingPath('/play')).toBe('/onboarding?next=%2Fplay');
    expect(googleStartPath('/play')).toBe('/api/auth/google/start?next=%2Fplay');
    expect(googleStartPath(null)).toBe('/api/auth/google/start');
  });

  it('con nombre va a next o a la portada; sin nombre pasa por el onboarding', () => {
    expect(afterLoginPath(true, '/challenge/abc')).toBe('/challenge/abc');
    expect(afterLoginPath(true, null)).toBe('/');
    expect(afterLoginPath(false, '/challenge/abc')).toBe('/onboarding?next=%2Fchallenge%2Fabc');
    expect(afterLoginPath(false, null)).toBe('/onboarding');
  });
});
