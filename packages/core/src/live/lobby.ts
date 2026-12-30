import type { TimeCategory } from '../categories';
import type { HandicapConfig } from '../clock/handicap';
import type { TimeControl } from '../clock/time-control';
import type { Color } from '../game/types';
import type { LiveGameState, LiveInvitee } from './types';

/** Tiempo que se espera a que el creador vuelva antes de retirar sus partidas del lobby. *(supuesto)* */
export const LOBBY_GRACE_MS = 15_000;

/**
 * Las abiertas y desafíos por correspondencia no se retiran cuando el creador se va: duran lo que
 * dura el plazo más largo. *(supuesto)*
 */
export const CORRESPONDENCE_ENTRY_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

/** Partida que espera rival: abierta (sin `invitee`) o desafío a una persona. Solo vive en el servidor. */
export interface LobbyEntry {
  gameId: string;
  creatorUserId: string;
  creator: { username: string; elo: number };
  timeControl: TimeControl;
  category: TimeCategory;
  handicap: HandicapConfig | null;
  /** El color con el que juega quien la creó (ya sorteado si era al azar). */
  creatorColor: Color;
  invitee: LiveInvitee | null;
  createdAt: number;
}

/** Partida en curso que se puede mirar. Es pública: no lleva ids de usuario. */
export interface LiveEntry {
  gameId: string;
  white: { username: string; elo: number };
  black: { username: string; elo: number };
  timeControl: TimeControl;
  category: TimeCategory;
  handicap: HandicapConfig | null;
  startedAt: number;
}

/** Partida por correspondencia en curso, con los ids para armar la vista de cada jugador. Solo vive en el servidor. */
export interface CorrespondenceEntry {
  gameId: string;
  white: LiveInvitee;
  black: LiveInvitee;
  toMove: Color;
  /** Instante límite (ms epoch) de quien tiene el turno. */
  deadline: number;
}

/** La entrada del lobby de una partida por correspondencia en curso; null si no corresponde. */
export function correspondenceEntryOf(state: LiveGameState): CorrespondenceEntry | null {
  const plan = state.correspondence;
  const { white, black } = state.players;
  if (state.status !== 'started' || !plan || plan.deadline === null || !white || !black) return null;
  return {
    gameId: state.id,
    white: { userId: white.userId, username: white.username },
    black: { userId: black.userId, username: black.username },
    toMove: plan.toMove,
    deadline: plan.deadline,
  };
}

/** Tope de seguridad: si el aviso de fin se perdiera, la partida deja de listarse pasado este tiempo. */
export const LIVE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Entradas en espera, el instante desde el que cada creador está ausente (por id de usuario),
 * las partidas en curso con reloj y las partidas por correspondencia en curso.
 */
export interface LobbyState {
  entries: LobbyEntry[];
  absentSince: Record<string, number>;
  live: LiveEntry[];
  correspondence: CorrespondenceEntry[];
}

/** Lo que ve el cliente: sin ids de usuario. */
export interface PublicLobbyEntry {
  gameId: string;
  creator: { username: string; elo: number };
  timeControl: TimeControl;
  category: TimeCategory;
  handicap: HandicapConfig | null;
  creatorColor: Color;
  invitee: string | null;
  createdAt: number;
  /** La creó quien mira: no puede aceptarla. */
  mine: boolean;
}

/** Una partida por correspondencia de quien mira. */
export interface MyCorrespondenceGame {
  gameId: string;
  opponent: string;
  /** El color de quien mira. */
  color: Color;
  myTurn: boolean;
  deadline: number;
}

export interface LobbyView {
  /** Abiertas a cualquiera (incluidas las propias, marcadas con `mine`). */
  open: PublicLobbyEntry[];
  /** Desafíos dirigidos a quien mira. */
  incoming: PublicLobbyEntry[];
  /** Desafíos que quien mira le hizo a otra persona. */
  outgoing: PublicLobbyEntry[];
  /** Partidas con reloj en curso: las ven todos, con o sin sesión. */
  live: LiveEntry[];
  /** Partidas por correspondencia de quien mira: primero las que le toca, por plazo. */
  correspondence: MyCorrespondenceGame[];
}

export type LobbyMessage = { type: 'lobby' } & LobbyView;

export const emptyLobby = (): LobbyState => ({ entries: [], absentSince: {}, live: [], correspondence: [] });

/** Completa lo que falte en un estado guardado por una versión anterior (sin `live` ni `correspondence`). */
export function normalizeLobby(
  stored: Omit<LobbyState, 'live' | 'correspondence'> & Partial<Pick<LobbyState, 'live' | 'correspondence'>>,
): LobbyState {
  return { ...stored, live: stored.live ?? [], correspondence: stored.correspondence ?? [] };
}

const isCorrespondence = (entry: LobbyEntry): boolean => entry.timeControl.kind === 'correspondence';

function publicEntry(entry: LobbyEntry, userId: string | null): PublicLobbyEntry {
  const { creatorUserId, invitee, ...rest } = entry;
  return { ...rest, invitee: invitee?.username ?? null, mine: userId !== null && creatorUserId === userId };
}

function myCorrespondence(entries: readonly CorrespondenceEntry[], userId: string | null): MyCorrespondenceGame[] {
  if (userId === null) return [];
  const mine: MyCorrespondenceGame[] = [];
  for (const entry of entries) {
    const color: Color | null =
      entry.white.userId === userId ? 'white' : entry.black.userId === userId ? 'black' : null;
    if (color === null) continue;
    const rival = color === 'white' ? entry.black : entry.white;
    mine.push({
      gameId: entry.gameId,
      opponent: rival.username,
      color,
      myTurn: entry.toMove === color,
      deadline: entry.deadline,
    });
  }
  return mine.sort((a, b) => Number(b.myTurn) - Number(a.myTurn) || a.deadline - b.deadline);
}

/** Vista personalizada; `userId` null es una persona sin sesión (solo ve las abiertas). */
export function lobbyViewFor(
  state: Pick<LobbyState, 'entries' | 'live' | 'correspondence'>,
  userId: string | null,
): LobbyView {
  const open: PublicLobbyEntry[] = [];
  const incoming: PublicLobbyEntry[] = [];
  const outgoing: PublicLobbyEntry[] = [];
  for (const entry of state.entries) {
    if (entry.invitee === null) open.push(publicEntry(entry, userId));
    else if (userId !== null && entry.invitee.userId === userId) incoming.push(publicEntry(entry, userId));
    else if (userId !== null && entry.creatorUserId === userId) outgoing.push(publicEntry(entry, userId));
  }
  return { open, incoming, outgoing, live: state.live, correspondence: myCorrespondence(state.correspondence, userId) };
}

/**
 * La entrada con reloj que `creatorUserId` ya tiene esperando rival (abierta o desafío), si hay.
 * Es el tope de una por persona; las de correspondencia no cuentan.
 */
export function waitingLiveEntryOf(state: Pick<LobbyState, 'entries'>, creatorUserId: string): LobbyEntry | null {
  return state.entries.find((e) => e.creatorUserId === creatorUserId && !isCorrespondence(e)) ?? null;
}

/** Reemplaza la entrada si ya estaba (mismo id de partida). */
export function addEntry(state: LobbyState, entry: LobbyEntry): LobbyState {
  return { ...state, entries: [...state.entries.filter((e) => e.gameId !== entry.gameId), entry] };
}

export function removeEntry(state: LobbyState, gameId: string): LobbyState {
  return pruneAbsent({ ...state, entries: state.entries.filter((e) => e.gameId !== gameId) });
}

/** La partida empezó: deja de esperar rival y pasa a la lista de en curso (reemplaza si ya estaba). */
export function startGame(state: LobbyState, gameId: string, live: LiveEntry): LobbyState {
  const waiting = removeEntry(state, gameId);
  return { ...waiting, live: [...waiting.live.filter((e) => e.gameId !== gameId), live] };
}

/** Una partida por correspondencia empezó o cambió el turno: reemplaza la entrada y deja de esperar rival. */
export function setCorrespondence(state: LobbyState, entry: CorrespondenceEntry): LobbyState {
  const waiting = removeEntry(state, entry.gameId);
  return { ...waiting, correspondence: [...waiting.correspondence.filter((e) => e.gameId !== entry.gameId), entry] };
}

/** La partida terminó o se anuló. */
export function endGame(state: LobbyState, gameId: string): LobbyState {
  return {
    ...state,
    live: state.live.filter((e) => e.gameId !== gameId),
    correspondence: state.correspondence.filter((e) => e.gameId !== gameId),
  };
}

/**
 * Descarta las partidas en curso más viejas que `LIVE_MAX_AGE_MS` y las esperas por correspondencia
 * más viejas que `CORRESPONDENCE_ENTRY_MAX_AGE_MS`.
 */
export function dropStale(state: LobbyState, now: number): LobbyState {
  return {
    ...state,
    live: state.live.filter((e) => now - e.startedAt < LIVE_MAX_AGE_MS),
    entries: state.entries.filter((e) => !isCorrespondence(e) || now - e.createdAt < CORRESPONDENCE_ENTRY_MAX_AGE_MS),
  };
}

/** Deja de seguir la ausencia de quien ya no tiene entradas que dependan de su presencia. */
function pruneAbsent(state: LobbyState): LobbyState {
  const creators = new Set(presenceBound(state).map((e) => e.creatorUserId));
  const absentSince = Object.fromEntries(Object.entries(state.absentSince).filter(([id]) => creators.has(id)));
  return { ...state, absentSince };
}

/** Las que se retiran cuando el creador se va: las de correspondencia sobreviven a su ausencia. */
const presenceBound = (state: Pick<LobbyState, 'entries'>): LobbyEntry[] =>
  state.entries.filter((e) => !isCorrespondence(e));

/** Anota desde cuándo falta cada creador y borra la marca de los que volvieron. */
export function syncPresence(state: LobbyState, present: ReadonlySet<string>, now: number): LobbyState {
  const absentSince: Record<string, number> = {};
  for (const { creatorUserId } of presenceBound(state)) {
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
  const entries = state.entries.filter((e) => isCorrespondence(e) || !gone(e.creatorUserId));
  return pruneAbsent({ ...state, entries });
}

/** Instante en que vence la próxima ausencia o la próxima espera por correspondencia; null si no hay nada. */
export function nextWithdrawal(state: LobbyState, graceMs: number): number | null {
  const times = [
    ...Object.values(state.absentSince).map((since) => since + graceMs),
    ...state.entries.filter(isCorrespondence).map((e) => e.createdAt + CORRESPONDENCE_ENTRY_MAX_AGE_MS),
  ];
  return times.length === 0 ? null : Math.min(...times);
}
