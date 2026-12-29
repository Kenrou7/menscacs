import type { Color, DrawClaimReason, LiveGameView } from '@menscacs/core';

/** De qué lado juega quien mira; `null` si solo mira (espectador o sin cuenta). */
export function colorOf(view: LiveGameView, username: string | null): Color | null {
  if (username === null) return null;
  const lower = username.toLowerCase();
  if (view.players.white?.username.toLowerCase() === lower) return 'white';
  if (view.players.black?.username.toLowerCase() === lower) return 'black';
  return null;
}

/** Una partida por correspondencia empezada se puede analizar aparte: nada de lo que se mueva ahí llega a la partida. */
export const isOngoingCorrespondence = (view: LiveGameView): boolean =>
  view.status === 'started' && view.timeControl.kind === 'correspondence';

/**
 * El análisis se ofrece cuando la partida terminó y, por correspondencia, también en curso.
 * Con reloj en curso, nadie (ni jugadores ni espectadores).
 */
export const canAnalyze = (view: LiveGameView): boolean => view.status === 'finished' || isOngoingCorrespondence(view);

/**
 * La revancha se ofrece a quien jugó, al terminar o anularse la partida (el servidor lo vuelve a validar).
 * Las partidas de torneo no tienen: las arma el torneo.
 */
export const canRematch = (view: LiveGameView, mine: Color | null): boolean =>
  mine !== null && view.tournament === null && (view.status === 'finished' || view.status === 'aborted');

/**
 * A dónde ir con la partida de revancha: a esperar o aceptar el desafío (`/challenge/:id`,
 * según quién la armó) o directo a jugar si ya empezó.
 */
export const rematchPath = (game: LiveGameView): string =>
  `/${game.status === 'started' ? 'game' : 'challenge'}/${encodeURIComponent(game.id)}`;

export interface GameControls {
  /** Puede mover: es jugador, la partida sigue, le toca y está viendo la posición en vivo. */
  canMove: boolean;
  /** Abandonar y ofrecer tablas con la jugada valen en toda partida en curso. */
  canResign: boolean;
  canOfferWithMove: boolean;
  /** El rival ofreció tablas y se puede responder. */
  incomingDraw: boolean;
  /** Ya ofrecí tablas y espero respuesta. */
  outgoingDraw: boolean;
  claim: DrawClaimReason | null;
}

const NONE: GameControls = {
  canMove: false,
  canResign: false,
  canOfferWithMove: false,
  incomingDraw: false,
  outgoingDraw: false,
  claim: null,
};

/** Qué puede hacer quien mira según el estado de la partida; el servidor igual valida todo. */
export function controlsFor(view: LiveGameView, mine: Color | null, reviewing: boolean): GameControls {
  if (mine === null || view.status !== 'started') return NONE;
  const myTurn = view.turn === mine;
  return {
    canMove: myTurn && !reviewing,
    canResign: true,
    canOfferWithMove: myTurn && !reviewing,
    incomingDraw: view.drawOffer !== null && view.drawOffer !== mine,
    outgoingDraw: view.drawOffer === mine,
    claim: view.claimableDraw,
  };
}
