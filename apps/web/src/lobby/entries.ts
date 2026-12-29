import type { Color, LiveEntry, PublicLobbyEntry } from '@menscacs/core';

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

/** Nadie acepta su propia partida; el servidor igual lo rechaza. */
export const canAccept = (entry: PublicLobbyEntry): boolean => !entry.mine;
