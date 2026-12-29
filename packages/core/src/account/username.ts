export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;

/** 3 a 20 caracteres: letras, números, `_` y `-`. Sin espacios ni acentos. */
export const USERNAME_PATTERN = /^[A-Za-z0-9_-]{3,20}$/;

export type UsernameResult = { ok: true; value: string } | { ok: false; error: 'invalid_username' };

/** No recorta espacios: " pepe" es inválido, no se corrige en silencio. */
export function validateUsername(raw: unknown): UsernameResult {
  if (typeof raw !== 'string' || !USERNAME_PATTERN.test(raw)) return { ok: false, error: 'invalid_username' };
  return { ok: true, value: raw };
}

/** Forma con la que se compara la unicidad: no distingue mayúsculas. */
export function normalizeUsername(username: string): string {
  return username.toLowerCase();
}

/**
 * Cuenta eliminada: la API reemplaza el nombre por una marca que ningún nombre válido puede tener
 * (empieza con `~`). Cada jugador eliminado de una misma vista lleva un número propio, así las
 * listas que usan el nombre como clave no chocan. La web la muestra como "Usuario eliminado".
 */
export const DELETED_USER_PREFIX = '~';

export function deletedUserName(index = 0): string {
  return `${DELETED_USER_PREFIX}${index}`;
}

export function isDeletedUserName(name: string): boolean {
  return name.startsWith(DELETED_USER_PREFIX);
}
