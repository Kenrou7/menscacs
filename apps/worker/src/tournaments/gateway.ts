import type {
  ClockControl,
  HandicapConfig,
  LiveGameState,
  MatchResult,
  TournamentApiErrorCode,
  TournamentLiveView,
  TournamentSystem,
} from '@menscacs/core';
import type { Env } from '../env';
import { USER_HEADER } from '../game/room';

/** Host ficticio: el Durable Object solo mira el método y la ruta. */
const ROOM_URL = 'https://tournament';

/** Quienes juegan, en el orden inicial congelado. `userId` nunca sale de los Durable Objects. */
export interface RoomPlayer {
  userId: string;
  username: string;
  elo: number;
}

export interface StartBody {
  id: string;
  system: TournamentSystem;
  /** Rondas en suizo; vueltas (1 o 2) en americano. */
  rounds: number;
  timeControl: ClockControl;
  handicap: HandicapConfig | null;
  breakMinutes: number;
  players: RoomPlayer[];
}

export interface ResultBody {
  gameId: string;
  result: MatchResult;
}

/** Corrección del organizador; `by` es su nombre de usuario (queda anotado). */
export interface CorrectBody {
  gameId: string;
  result: MatchResult;
  by: string;
}

export interface WithdrawBody {
  userId: string;
}

export type TournamentReply<T = object> = ({ ok: true } & T) | { ok: false; error: TournamentApiErrorCode };

export type LiveReply = TournamentReply<{ live: TournamentLiveView }>;

export function tournamentRoomOf(env: Env, id: string): DurableObjectStub {
  return env.TOURNAMENT.get(env.TOURNAMENT.idFromName(id));
}

export async function callTournament<T = object>(
  env: Env,
  id: string,
  path: string,
  init: { method: 'GET'; viewerId?: string | null } | { method: 'POST'; body: object },
): Promise<TournamentReply<T>> {
  const headers = new Headers();
  if (init.method === 'GET' && init.viewerId) headers.set(USER_HEADER, init.viewerId);
  const response = await tournamentRoomOf(env, id).fetch(`${ROOM_URL}${path}`, {
    method: init.method,
    headers,
    ...(init.method === 'POST' ? { body: JSON.stringify(init.body) } : {}),
  });
  return (await response.json()) as TournamentReply<T>;
}

/** Resultado de la partida para el torneo; null = tablas. Una anulada no puede darse en torneo. */
export function matchResultOf(state: LiveGameState): MatchResult {
  if (state.status === 'aborted') console.error('tournament: partida de torneo anulada, se cuenta como tablas', state.id);
  return state.result?.winner ?? 'draw';
}

/** La partida de torneo terminó: se lo avisa al torneo (idempotente; si falla, la sala reintenta). */
export async function reportTournamentResult(env: Env, state: LiveGameState): Promise<void> {
  if (!state.tournament) return;
  const body: ResultBody = { gameId: state.id, result: matchResultOf(state) };
  const reply = await callTournament(env, state.tournament.id, '/result', { method: 'POST', body });
  if (!reply.ok) throw new Error(`tournament: el torneo ${state.tournament.id} rechazó el resultado: ${reply.error}`);
}
