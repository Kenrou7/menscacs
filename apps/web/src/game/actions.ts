import type { Color, DrawClaimReason, LiveGameView } from '@menscacs/core';

/** De qué lado juega quien mira; `null` si solo mira (espectador o sin cuenta). */
export function colorOf(view: LiveGameView, username: string | null): Color | null {
  if (username === null) return null;
  const lower = username.toLowerCase();
  if (view.players.white?.username.toLowerCase() === lower) return 'white';
  if (view.players.black?.username.toLowerCase() === lower) return 'black';
  return null;
}

/** El análisis se ofrece recién cuando la partida terminó; antes, nadie (ni jugadores ni espectadores). */
export const canAnalyze = (view: LiveGameView): boolean => view.status === 'finished';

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
