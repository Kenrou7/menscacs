import type { LobbyMessage, LobbyView, PublicLobbyEntry } from '@menscacs/core';

export const EMPTY_LOBBY: LobbyView = { open: [], incoming: [], outgoing: [] };

function isEntry(value: unknown): value is PublicLobbyEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  const creator = entry.creator as Record<string, unknown> | null | undefined;
  return (
    typeof entry.gameId === 'string' &&
    typeof creator === 'object' &&
    creator !== null &&
    typeof creator.username === 'string' &&
    typeof creator.elo === 'number' &&
    typeof entry.timeControl === 'object' &&
    entry.timeControl !== null
  );
}

function entriesOf(value: unknown): PublicLobbyEntry[] | null {
  return Array.isArray(value) && value.every(isEntry) ? value : null;
}

/** Valida lo mínimo de lo que manda el lobby; lo que no se entiende se descarta. */
export function parseLobbyMessage(raw: string): LobbyMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  const open = entriesOf(record.open);
  const incoming = entriesOf(record.incoming);
  const outgoing = entriesOf(record.outgoing);
  if (record.type !== 'lobby' || !open || !incoming || !outgoing) return null;
  return { type: 'lobby', open, incoming, outgoing };
}
