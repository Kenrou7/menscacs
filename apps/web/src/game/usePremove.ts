import { Game, premoveCandidates, resolvePremove, type Color, type LegalMove, type LiveGameView } from '@menscacs/core';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MoveRequest } from '../board/interaction';
import type { GameControls } from './actions';

interface Options {
  view: LiveGameView;
  mine: Color | null;
  reviewing: boolean;
  pending: boolean;
  controls: GameControls;
  /** Envía la jugada al servidor igual que una jugada normal. */
  sendMove: (move: MoveRequest) => void;
}

/**
 * Una jugada anticipada: se elige mientras mueve el rival y sale apenas llega su jugada.
 * Si ya no es legal se descarta sin avisar. El servidor la valida como cualquier otra.
 */
export function usePremove({ view, mine, reviewing, pending, controls, sendMove }: Options) {
  const [premove, setPremove] = useState<MoveRequest | null>(null);
  const send = useRef(sendMove);
  useLayoutEffect(() => {
    send.current = sendMove;
  });

  // Si termina la partida o se pasa a repasar, la jugada anticipada se pierde (ajuste durante el render).
  if (premove && (view.status !== 'started' || reviewing)) setPremove(null);

  // Por correspondencia no hay premove: las jugadas se confirman una a una y el rival tarda días.
  const canPremove =
    view.timeControl.kind === 'clock' &&
    mine !== null &&
    view.status === 'started' &&
    view.turn !== mine &&
    !reviewing &&
    !pending;
  const legalMoves = useMemo<LegalMove[]>(() => {
    if (controls.canMove) return Game.fromFen(view.fen).legalMoves();
    return canPremove ? premoveCandidates(view.fen, mine) : [];
  }, [controls.canMove, canPremove, view.fen, mine]);

  // Antes de pintar: la jugada del rival y la propia salen en el mismo cuadro.
  useLayoutEffect(() => {
    if (!premove) return;
    if (view.status !== 'started' || reviewing) return;
    if (view.turn !== mine || pending) return;
    // Enviar es un efecto de verdad (red) y la jugada anticipada se consume en el mismo paso.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPremove(null);
    const legal = resolvePremove(premove, Game.fromFen(view.fen).legalMoves());
    if (legal) send.current(legal);
  }, [premove, view.fen, view.turn, view.status, mine, reviewing, pending]);

  return {
    legalMoves,
    premove,
    canPremove,
    /** Pone la jugada anticipada; no hace nada si no corresponde anticipar. */
    set: (move: MoveRequest) => {
      if (canPremove) setPremove(move);
    },
    cancel: () => setPremove(null),
  };
}
