import type { LiveEntry, LobbyMessage, LobbyView, MyCorrespondenceGame, PublicLobbyEntry } from '@menscacs/core';

export const EMPTY_LOBBY: LobbyView = { open: [], incoming: [], outgoing: [], live: [], correspondence: [] };

function isCorrespondenceGame(value: unknown): value is MyCorrespondenceGame {
  if (typeof value !== 'object' || value === null) return false;
  const game = value as Record<string, unknown>;
  return (
    typeof game.gameId === 'string' &&
    typeof game.opponent === 'string' &&
    (game.color === 'white' || game.color === 'black') &&
    typeof game.myTurn === 'boolean' &&
    typeof game.deadline === 'number'
  );
}

function isPlayer(value: unknown): boolean {
  const player = value as Record<string, unknown> | null | undefined;
  return typeof player === 'object' && player !== null && typeof player.username === 'string' && typeof player.elo === 'number';
}

function isLiveEntry(value: unknown): value is LiveEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.gameId === 'string' &&
    isPlayer(entry.white) &&
    isPlayer(entry.black) &&
    typeof entry.timeControl === 'object' &&
    entry.timeControl !== null &&
    typeof entry.startedAt === 'number'
  );
}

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
  const live = Array.isArray(record.live) && record.live.every(isLiveEntry) ? record.live : null;
  const correspondence =
    Array.isArray(record.correspondence) && record.correspondence.every(isCorrespondenceGame) ? record.correspondence : null;
  if (record.type !== 'lobby' || !open || !incoming || !outgoing || !live || !correspondence) return null;
  return { type: 'lobby', open, incoming, outgoing, live, correspondence };
}
