import type { TournamentApiErrorCode } from '@menscacs/core';
import { jsonNoStore } from '../http';

const STATUS: Record<TournamentApiErrorCode, number> = {
  invalid_body: 400,
  invalid_tournament: 400,
  unauthorized: 401,
  forbidden: 403,
  rate_limited: 429,
  not_found: 404,
  registration_closed: 409,
  already_started: 409,
  already_joined: 409,
  not_joined: 409,
  not_enough_players: 409,
  too_many_rounds: 409,
  conflict: 409,
  not_started: 409,
  already_finished: 409,
  already_withdrawn: 409,
  game_in_progress: 409,
  upgrade_required: 426,
};

export function fail(error: TournamentApiErrorCode): Response {
  return jsonNoStore({ ok: false, error }, STATUS[error]);
}
