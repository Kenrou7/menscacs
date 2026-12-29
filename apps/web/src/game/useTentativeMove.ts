import type { LiveGameView } from '@menscacs/core';
import { useState } from 'react';
import type { MoveRequest } from '../board/interaction';
import { stillValid, tentativeMove, type TentativeMove } from './tentative';

interface Options {
  view: LiveGameView;
  /** Solo por correspondencia, y mientras a quien mira le toca mover. */
  enabled: boolean;
  /** Envía la jugada al servidor igual que una jugada normal. */
  sendMove: (move: MoveRequest) => void;
}

/**
 * Por correspondencia cada jugada se confirma antes de enviarla: primero se ve en el tablero como
 * jugada tentativa y recién al confirmar sale hacia el servidor.
 */
export function useTentativeMove({ view, enabled, sendMove }: Options) {
  const [stored, setStored] = useState<TentativeMove | null>(null);
  const tentative = enabled ? stillValid(stored, view.fen) : null;

  return {
    tentative,
    propose: (move: MoveRequest) => setStored(tentativeMove(view.fen, move)),
    confirm: () => {
      if (!tentative) return;
      setStored(null);
      sendMove(tentative.move);
    },
    cancel: () => setStored(null),
  };
}
