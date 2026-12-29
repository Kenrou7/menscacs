import type { TimeCategory } from '../categories';
import type { HandicapConfig } from '../clock/handicap';
import type { ClockControl } from '../clock/time-control';
import type { Color } from '../game/types';
import type { LiveInvitee } from './types';

/** Tiempo que se espera a que el creador vuelva antes de retirar sus partidas del lobby. *(supuesto)* */
export const LOBBY_GRACE_MS = 15_000;

/** Partida que espera rival: abierta (sin `invitee`) o desafío a una persona. Solo vive en el servidor. */
export interface LobbyEntry {
  gameId: string;
  creatorUserId: string;
  creator: { username: string; elo: number };
  timeControl: ClockControl;
  category: TimeCategory;
  handicap: HandicapConfig | null;
  /** El color con el que juega quien la creó (ya sorteado si era al azar). */
  creatorColor: Color;
  invitee: LiveInvitee | null;
  createdAt: number;
}

/** Entradas más el instante desde el que cada creador está ausente (por id de usuario). */
export interface LobbyState {
  entries: LobbyEntry[];
  absentSince: Record<string, number>;
}

/** Lo que ve el cliente: sin ids de usuario. */
export interface PublicLobbyEntry {
  gameId: string;
  creator: { username: string; elo: number };
  timeControl: ClockControl;
  category: TimeCategory;
  handicap: HandicapConfig | null;
  creatorColor: Color;
  invitee: string | null;
  createdAt: number;
  /** La creó quien mira: no puede aceptarla. */
  mine: boolean;
}

export interface LobbyView {
  /** Abiertas a cualquiera (incluidas las propias, marcadas con `mine`). */
  open: PublicLobbyEntry[];
  /** Desafíos dirigidos a quien mira. */
  incoming: PublicLobbyEntry[];
  /** Desafíos que quien mira le hizo a otra persona. */
  outgoing: PublicLobbyEntry[];
}

export type LobbyMessage = { type: 'lobby' } & LobbyView;

export const emptyLobby = (): LobbyState => ({ entries: [], absentSince: {} });

function publicEntry(entry: LobbyEntry, userId: string | null): PublicLobbyEntry {
  const { creatorUserId, invitee, ...rest } = entry;
  return { ...rest, invitee: invitee?.username ?? null, mine: userId !== null && creatorUserId === userId };
}

/** Vista personalizada; `userId` null es una persona sin sesión (solo ve las abiertas). */
export function lobbyViewFor(entries: readonly LobbyEntry[], userId: string | null): LobbyView {
  const open: PublicLobbyEntry[] = [];
  const incoming: PublicLobbyEntry[] = [];
  const outgoing: PublicLobbyEntry[] = [];
  for (const entry of entries) {
    if (entry.invitee === null) open.push(publicEntry(entry, userId));
    else if (userId !== null && entry.invitee.userId === userId) incoming.push(publicEntry(entry, userId));
    else if (userId !== null && entry.creatorUserId === userId) outgoing.push(publicEntry(entry, userId));
  }
  return { open, incoming, outgoing };
}

/** Reemplaza la entrada si ya estaba (mismo id de partida). */
export function addEntry(state: LobbyState, entry: LobbyEntry): LobbyState {
  return { ...state, entries: [...state.entries.filter((e) => e.gameId !== entry.gameId), entry] };
}

export function removeEntry(state: LobbyState, gameId: string): LobbyState {
  return pruneAbsent({ ...state, entries: state.entries.filter((e) => e.gameId !== gameId) });
}

/** Deja de seguir la ausencia de quien ya no tiene entradas. */
function pruneAbsent(state: LobbyState): LobbyState {
  const creators = new Set(state.entries.map((e) => e.creatorUserId));
  const absentSince = Object.fromEntries(Object.entries(state.absentSince).filter(([id]) => creators.has(id)));
  return { ...state, absentSince };
}

/** Anota desde cuándo falta cada creador y borra la marca de los que volvieron. */
export function syncPresence(state: LobbyState, present: ReadonlySet<string>, now: number): LobbyState {
  const absentSince: Record<string, number> = {};
  for (const { creatorUserId } of state.entries) {
    if (!present.has(creatorUserId)) absentSince[creatorUserId] = state.absentSince[creatorUserId] ?? now;
  }
  return { ...state, absentSince };
}

/** Retira las entradas de quienes llevan ausentes `graceMs` o más. */
export function withdrawAbsent(state: LobbyState, now: number, graceMs: number): LobbyState {
  const gone = (id: string): boolean => {
    const since = state.absentSince[id];
    return since !== undefined && now - since >= graceMs;
  };
  return pruneAbsent({ ...state, entries: state.entries.filter((e) => !gone(e.creatorUserId)) });
}

/** Instante en que vence la próxima ausencia; null si no hay nadie ausente. */
export function nextWithdrawal(state: LobbyState, graceMs: number): number | null {
  const times = Object.values(state.absentSince);
  return times.length === 0 ? null : Math.min(...times) + graceMs;
}
