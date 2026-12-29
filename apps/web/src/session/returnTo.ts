import { safeReturnPath } from '@menscacs/core';

/** La ruta de `?next=` en la URL, solo si es interna (nunca se redirige a otro sitio). */
export function nextFromSearch(search: string): string | null {
  return safeReturnPath(new URLSearchParams(search).get('next'));
}

const withNext = (path: string, next: string | null): string =>
  next === null ? path : `${path}?next=${encodeURIComponent(next)}`;

export const loginPath = (next: string | null): string => withNext('/login', next);
export const onboardingPath = (next: string | null): string => withNext('/onboarding', next);

/** Adónde ir cuando ya hay sesión: a `next`, o a elegir nombre (conservando `next`) si todavía no hay. */
export function afterLoginPath(hasUsername: boolean, next: string | null): string {
  return hasUsername ? (next ?? '/') : onboardingPath(next);
}

/** Link de Google que conserva la ruta de retorno. */
export const googleStartPath = (next: string | null): string => withNext('/api/auth/google/start', next);
