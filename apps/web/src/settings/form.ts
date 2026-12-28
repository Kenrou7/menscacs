import {
  parseSettingsRequest,
  TIME_CATEGORIES,
  type DeclaredElo,
  type ParseResult,
  type SettingsRequest,
} from '@menscacs/core';
import type { EloInputs } from '../session/form';

/** Los campos arrancan con lo cargado; sin cargar quedan vacíos. */
export function eloInputsFrom(declared: DeclaredElo): EloInputs {
  const inputs: EloInputs = {};
  for (const category of TIME_CATEGORIES) {
    const value = declared[category];
    if (value !== undefined) inputs[category] = String(value);
  }
  return inputs;
}

/**
 * Compara los campos con lo cargado y arma solo lo que cambió: un número nuevo se guarda y
 * un campo vacío en una categoría cargada la borra (`null`). Valida con el parser del servidor.
 */
export function buildEloChanges(declared: DeclaredElo, inputs: EloInputs): ParseResult<SettingsRequest> {
  const elo: Record<string, number | null> = {};
  for (const category of TIME_CATEGORIES) {
    const text = (inputs[category] ?? '').trim();
    const current = declared[category];
    if (text === '') {
      if (current !== undefined) elo[category] = null;
    } else if (Number(text) !== current) {
      elo[category] = Number(text);
    }
  }
  return parseSettingsRequest({ elo });
}

export function hasEloChanges(request: SettingsRequest): boolean {
  return Object.keys(request.elo ?? {}).length > 0;
}
