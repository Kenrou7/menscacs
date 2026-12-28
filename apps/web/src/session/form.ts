import { parseUsernameRequest, type ParseResult, type TimeCategory, type UsernameRequest } from '@menscacs/core';
import type { MessageKey } from '../i18n';
import type { ApiError } from './api';

export type EloInputs = Partial<Record<TimeCategory, string>>;

/** Arma el pedido con la misma validación del servidor; un campo de Elo vacío no se manda. */
export function buildUsernameRequest(username: string, eloInputs: EloInputs): ParseResult<UsernameRequest> {
  const elo: Record<string, number> = {};
  for (const [category, text] of Object.entries(eloInputs)) {
    if (text.trim() !== '') elo[category] = Number(text);
  }
  return parseUsernameRequest({ username, elo });
}

export function errorMessageKey(error: ApiError): MessageKey {
  return `auth.error.${error}`;
}
