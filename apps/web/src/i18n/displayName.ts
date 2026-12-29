import { isDeletedUserName } from '@menscacs/core';
import type { MessageKey } from './index';

/**
 * El nombre tal como se muestra: la API manda una marca (`~0`, `~1`…) por cada cuenta eliminada
 * y acá se convierte en el texto "Usuario eliminado" del idioma elegido.
 */
export function displayName(username: string, t: (key: MessageKey) => string): string {
  return isDeletedUserName(username) ? t('user.deleted') : username;
}

/** Una cuenta eliminada no tiene perfil: no se enlaza. */
export const hasProfile = (username: string): boolean => !isDeletedUserName(username);
