import { maxSwissRounds, suggestedSwissRounds, type TournamentView } from '@menscacs/core';

/** Mínimo de inscriptos para empezar (lo mismo que exige el servidor). */
export const MIN_PLAYERS_TO_START = 2;

/** Quién mira la pantalla: sin cuenta, con cuenta pero sin nombre, o lista para actuar. */
export type Viewer = 'guest' | 'unnamed' | 'member';

export interface TournamentActions {
  /** Hay que ingresar (o elegir nombre) para poder inscribirse. */
  needsAccount: boolean;
  canJoin: boolean;
  canLeave: boolean;
  /** La inscripción está cerrada y quien mira no está inscripto. */
  registrationClosed: boolean;
  canClose: boolean;
  canOpen: boolean;
  canRemove: boolean;
  canEditRounds: boolean;
  canStart: boolean;
  /** Se puede empezar, pero faltan inscriptos: el botón se ve deshabilitado. */
  startBlocked: boolean;
}

/** Qué acciones mostrar según el estado del torneo, la sesión y si es el organizador (el servidor lo vuelve a verificar). */
export function availableActions(tournament: TournamentView, viewer: Viewer): TournamentActions {
  const { status, viewer: who, players, system } = tournament;
  // Empezado o terminado, la inscripción y la configuración quedan fijas.
  const editable = status === 'registration' || status === 'closed';
  const organizer = who.isOrganizer && viewer === 'member';
  const canStart = organizer && editable;
  return {
    needsAccount: viewer !== 'member' && status === 'registration',
    canJoin: viewer === 'member' && status === 'registration' && !who.joined,
    canLeave: viewer === 'member' && editable && who.joined,
    registrationClosed: status === 'closed' && !who.joined,
    canClose: organizer && status === 'registration',
    canOpen: organizer && status === 'closed',
    canRemove: organizer && editable,
    canEditRounds: organizer && editable && system === 'swiss',
    canStart,
    startBlocked: canStart && players.length < MIN_PLAYERS_TO_START,
  };
}

/** El torneo ya tiene vista en vivo (empezó o terminó). */
export const hasStarted = (status: TournamentView['status']): boolean => status === 'started' || status === 'finished';

/** Rondas sugeridas y máximas de suizo para la cantidad actual de inscriptos. */
export function swissAdvice(playerCount: number): { suggested: number; max: number } {
  return { suggested: suggestedSwissRounds(playerCount), max: maxSwissRounds(playerCount) };
}

/** El link para compartir: la ruta del torneo sobre el origen de la página. */
export const tournamentLink = (origin: string, id: string): string => `${origin}/tournaments/${encodeURIComponent(id)}`;

/** La ruta interna del torneo. */
export const tournamentPath = (id: string): string => `/tournaments/${encodeURIComponent(id)}`;
