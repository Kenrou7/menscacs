import type { Color, LiveEntry, LobbyView, PublicLobbyEntry } from '@menscacs/core';

/** Las que empezaron hace menos tiempo primero. */
export function recentLiveFirst(entries: readonly LiveEntry[]): LiveEntry[] {
  return [...entries].sort((a, b) => b.startedAt - a.startedAt);
}

/** Las más nuevas primero: son las que probablemente siguen con su creador mirando. */
export function newestFirst(entries: readonly PublicLobbyEntry[]): PublicLobbyEntry[] {
  return [...entries].sort((a, b) => b.createdAt - a.createdAt);
}

/** El color que juega quien acepta: el opuesto al del creador. */
export const guestColorOf = (entry: PublicLobbyEntry): Color => (entry.creatorColor === 'white' ? 'black' : 'white');

/**
 * El desafío con reloj (abierto o por nombre) que quien mira ya tiene esperando rival, si hay:
 * solo se permite uno. Las de correspondencia no cuentan.
 */
export function ownWaitingLive(lobby: Pick<LobbyView, 'open' | 'outgoing'>): PublicLobbyEntry | null {
  const own = [...lobby.open.filter((entry) => entry.mine), ...lobby.outgoing];
  return own.find((entry) => entry.timeControl.kind === 'clock') ?? null;
}

/** Nadie acepta su propia partida; el servidor igual lo rechaza. */
export const canAccept = (entry: PublicLobbyEntry): boolean => !entry.mine;
