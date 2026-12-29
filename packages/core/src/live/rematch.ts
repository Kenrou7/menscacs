import type { HandicapConfig } from '../clock/handicap';
import type { ClockControl } from '../clock/time-control';
import type { Color } from '../game/types';
import { colorOf, opposite } from './replay';
import type { LiveErrorCode, LiveGameState, LiveInvitee } from './types';

/** Lo que hace falta para armar la revancha de quien la pide. */
export interface RematchOffer {
  /** Revancha ya armada para esta partida (por cualquiera de los dos); `null` si no hay. */
  existing: string | null;
  timeControl: ClockControl;
  handicap: HandicapConfig | null;
  /** Color de quien la pide: el opuesto al que tuvo. */
  color: Color;
  opponent: LiveInvitee;
}

export type RematchResult = { ok: true; offer: RematchOffer } | { ok: false; error: LiveErrorCode };

/** Solo los jugadores y solo con la partida terminada o anulada; mismas condiciones, colores invertidos. */
export function rematchOffer(state: LiveGameState, userId: string): RematchResult {
  const mine = colorOf(state, userId);
  if (mine === null) return { ok: false, error: 'not_a_player' };
  if (state.status !== 'finished' && state.status !== 'aborted') return { ok: false, error: 'game_not_over' };
  const rival = state.players[opposite(mine)];
  if (!rival) return { ok: false, error: 'not_a_player' };
  return {
    ok: true,
    offer: {
      existing: state.rematch ?? null,
      timeControl: state.timeControl,
      handicap: state.handicap,
      color: opposite(mine),
      opponent: { userId: rival.userId, username: rival.username },
    },
  };
}
