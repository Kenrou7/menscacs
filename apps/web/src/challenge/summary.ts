import {
  DEFAULT_ELO,
  startingTimes,
  type Color,
  type HandicapConfig,
  type LiveGameView,
  type TimeCategory,
  type TimeControl,
} from '@menscacs/core';

export interface InviteSummary {
  timeControl: TimeControl;
  category: TimeCategory;
  creator: { username: string; elo: number; color: Color };
  /** El color que juega quien acepta: el opuesto al del creador. */
  guestColor: Color;
  /** Tiempo inicial de cada uno, en ms; por correspondencia no hay tiempo de cada uno, solo días por jugada. */
  times: { creator: number; guest: number } | null;
  handicap: HandicapConfig | null;
}

/** Quién creó la partida: el único jugador puesto mientras espera rival. */
export function creatorOf(view: LiveGameView): { username: string; elo: number; color: Color } | null {
  if (view.players.white) return { ...view.players.white, color: 'white' };
  if (view.players.black) return { ...view.players.black, color: 'black' };
  return null;
}

/**
 * Quién es quien mira respecto de la invitación: `open` si cualquiera puede aceptar, `invitee` si
 * el desafío es para él y `other` si es para otra persona (sin sesión también puede ser el desafiado).
 */
export function inviteRole(view: LiveGameView, username: string | null): 'open' | 'invitee' | 'other' {
  if (view.invitee === null) return 'open';
  return username !== null && username.toLowerCase() === view.invitee.toLowerCase() ? 'invitee' : 'other';
}

/**
 * Lo que ve quien recibe la invitación antes de aceptar. Los tiempos se calculan con el Elo del creador
 * y el de quien mira (`guestElo`); sin cuenta se usa el Elo por defecto.
 */
export function summarizeInvite(view: LiveGameView, guestElo: number = DEFAULT_ELO): InviteSummary | null {
  const creator = creatorOf(view);
  if (!creator) return null;
  const guestColor: Color = creator.color === 'white' ? 'black' : 'white';
  const elo = creator.color === 'white' ? { white: creator.elo, black: guestElo } : { white: guestElo, black: creator.elo };
  const times = view.timeControl.kind === 'clock' ? startingTimes(view.timeControl, elo, view.handicap) : null;
  return {
    timeControl: view.timeControl,
    category: view.category,
    creator,
    guestColor,
    times: times && { creator: times[creator.color], guest: times[guestColor] },
    handicap: view.handicap,
  };
}
