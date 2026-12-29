import { maxSwissRounds, parseCorrectResultRequest, parseRemovePlayerRequest, parseRoundsRequest, type TournamentStatus } from '@menscacs/core';
import type { Deps, Env } from '../env';
import { readJson } from '../request';
import { findUserByUsername } from '../users';
import { fail } from './fail';
import { callTournament } from './gateway';
import { liveOf } from './live';
import { respondView } from './respond';
import {
  addPlayer,
  changeRounds,
  changeStatus,
  findTournament,
  loadPlayers,
  removePlayer,
  startTournament,
  type TournamentRow,
} from './store';
import { orderPlayers } from './view';

export interface ActionContext {
  env: Env;
  deps: Deps;
  request: Request;
  row: TournamentRow;
  /** El usuario de la sesión (ya con nombre elegido). */
  actor: { id: string };
}

type Handler = (context: ActionContext) => Promise<Response>;

/** Ya empezó (o terminó): la inscripción y la configuración quedaron fijas. */
const begun = (status: TournamentStatus): boolean => status === 'started' || status === 'finished';

const answer = ({ env, row, actor }: ActionContext): Promise<Response> => respondView(env, row.id, actor.id);

async function join(context: ActionContext): Promise<Response> {
  const { env, deps, row, actor } = context;
  if (begun(row.status)) return fail('already_started');
  if (row.status === 'closed') return fail('registration_closed');
  if (!(await addPlayer(env.DB, row.id, actor.id, deps.now()))) {
    // O ya estaba inscripto o la inscripción se cerró justo ahora.
    const joined = (await loadPlayers(env.DB, row)).some((player) => player.user_id === actor.id);
    return fail(joined ? 'already_joined' : 'registration_closed');
  }
  return answer(context);
}

async function leave(context: ActionContext): Promise<Response> {
  const { env, row, actor } = context;
  if (begun(row.status)) return fail('already_started');
  return (await removePlayer(env.DB, row.id, actor.id)) ? answer(context) : fail('not_joined');
}

/** Cierra o reabre la inscripción; repetir lo ya hecho no es un error. */
function reopening(from: TournamentStatus, to: TournamentStatus): Handler {
  return async (context) => {
    const { env, row } = context;
    if (begun(row.status)) return fail('already_started');
    // El cambio es condicional: si el torneo empezó justo ahora no pisa nada y la respuesta ya lo muestra.
    if (row.status === from) await changeStatus(env.DB, row.id, from, to);
    return answer(context);
  };
}

async function remove(context: ActionContext): Promise<Response> {
  const { env, request, row } = context;
  if (begun(row.status)) return fail('already_started');
  const body = await readJson(request);
  const parsed = parseRemovePlayerRequest(body.ok ? body.value : null);
  if (!parsed.ok) return fail(parsed.error);
  const user = await findUserByUsername(env.DB, parsed.value.username);
  if (!user || !(await removePlayer(env.DB, row.id, user.id))) return fail('not_joined');
  return answer(context);
}

async function setRounds(context: ActionContext): Promise<Response> {
  const { env, request, row } = context;
  if (begun(row.status)) return fail('already_started');
  const body = await readJson(request);
  const parsed = parseRoundsRequest(row.system, body.ok ? body.value : null);
  if (!parsed.ok) return fail(parsed.error);
  if (!(await changeRounds(env.DB, row.id, parsed.value.rounds))) return fail('already_started');
  return answer(context);
}

/** Intentos de empezar si los inscriptos cambian entre la lectura y el batch. */
const START_ATTEMPTS = 3;

async function start(context: ActionContext): Promise<Response> {
  const { env, deps } = context;
  let row: TournamentRow | null = context.row;
  for (let attempt = 0; attempt < START_ATTEMPTS && row; attempt += 1) {
    if (begun(row.status)) return fail('already_started');
    const players = await loadPlayers(env.DB, row);
    if (players.length < 2) return fail('not_enough_players');
    if (row.system === 'swiss' && row.rounds > maxSwissRounds(players.length)) return fail('too_many_rounds');
    // El orden y el Elo se congelan acá: después, cambiar el Elo declarado no reordena.
    const order = orderPlayers(players, false).map((player) => ({ userId: player.user_id, elo: player.elo }));
    // La respuesta pide la vista en vivo y eso arranca la sala del torneo (ver `liveOf`).
    if (await startTournament(env.DB, row.id, order, deps.now())) return answer(context);
    row = await findTournament(env.DB, row.id);
  }
  return fail(row && begun(row.status) ? 'already_started' : 'conflict');
}

/**
 * El jugador se retira: la sala del torneo deja de emparejarlo y abandona su partida en juego.
 * Antes se asegura que la sala exista (si no se pudo arrancar al empezar, se arranca acá).
 */
async function leaveRunning(context: ActionContext): Promise<Response> {
  const { env, row, actor } = context;
  if (row.status === 'finished') return fail('already_finished');
  if (row.status !== 'started') return fail('not_started');
  await liveOf(env, row, actor.id);
  const reply = await callTournament(env, row.id, '/withdraw', { method: 'POST', body: { userId: actor.id } });
  return reply.ok ? answer(context) : fail(reply.error);
}

/** El organizador corrige el resultado de una partida terminada; la sala anota quién lo hizo. */
async function correct(context: ActionContext): Promise<Response> {
  const { env, request, row, actor } = context;
  if (row.status !== 'started' && row.status !== 'finished') return fail('not_started');
  const body = await readJson(request);
  const parsed = parseCorrectResultRequest(body.ok ? body.value : null);
  if (!parsed.ok) return fail(parsed.error);
  await liveOf(env, row, actor.id);
  const reply = await callTournament(env, row.id, '/correct', {
    method: 'POST',
    body: { ...parsed.value, by: row.organizer_name },
  });
  return reply.ok ? answer(context) : fail(reply.error);
}

/** Acciones de cualquier usuario con nombre. */
const PLAYER_ACTIONS = { join, leave, withdraw: leaveRunning } satisfies Record<string, Handler>;

/** Acciones que solo puede hacer el organizador. */
const ORGANIZER_ACTIONS = {
  correct,
  close: reopening('registration', 'closed'),
  open: reopening('closed', 'registration'),
  remove,
  rounds: setRounds,
  start,
} satisfies Record<string, Handler>;

export type ActionName = keyof typeof PLAYER_ACTIONS | keyof typeof ORGANIZER_ACTIONS;

export function isActionName(value: string): value is ActionName {
  return value in PLAYER_ACTIONS || value in ORGANIZER_ACTIONS;
}

/** Ejecuta la acción; las del organizador se verifican acá, con el usuario de la sesión. */
export function runAction(name: ActionName, context: ActionContext): Promise<Response> {
  if (name in PLAYER_ACTIONS) return PLAYER_ACTIONS[name as keyof typeof PLAYER_ACTIONS](context);
  if (context.row.organizer_id !== context.actor.id) return Promise.resolve(fail('forbidden'));
  return ORGANIZER_ACTIONS[name as keyof typeof ORGANIZER_ACTIONS](context);
}
