import { Game } from '@menscacs/core';
import { useReducer, useState } from 'react';
import { announceMove } from '../board/announce';
import { Board } from '../board/Board';
import { PlayerStrip } from '../board/PlayerStrip';
import { stripColors } from '../board/strip';
import type { Orientation } from '../board/geometry';
import type { MoveRequest } from '../board/interaction';
import { useI18n } from '../i18n';

/** Posición inicial; con `?fen=` válido arranca desde esa (útil para probar coronaciones y jaques). */
function createGame(): Game {
  const fen = new URLSearchParams(window.location.search).get('fen');
  if (fen) {
    try {
      return Game.fromFen(fen);
    } catch {
      // FEN inválido: se juega desde la posición inicial.
    }
  }
  return new Game();
}

/*
 * Temporal: tablero de prueba con una partida local. La carta de análisis lo
 * reemplaza por la revisión real de la partida.
 */
export function AnalysisBoard() {
  const { t } = useI18n();
  const [game] = useState(createGame);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [orientation, setOrientation] = useState<Orientation>('white');
  const [announcement, setAnnouncement] = useState('');

  function onMove(move: MoveRequest): void {
    const record = game.move(move);
    setAnnouncement(announceMove(record.san, t));
    refresh();
  }

  const strips = stripColors(orientation);
  const over = game.result !== null;
  const last = game.history.at(-1)?.uci;
  const status = over ? t('analysis.status.over') : t(game.turn === 'white' ? 'analysis.status.white' : 'analysis.status.black');

  return (
    <>
      <h1>{t('page.analysis.title')}</h1>
      <div className="board-controls">
        <button type="button" className="button secondary" onClick={() => setOrientation(orientation === 'white' ? 'black' : 'white')}>
          {t('board.flip')}
        </button>
        <span data-testid="status">{status}</span>
      </div>
      <PlayerStrip color={strips.top} />
      <Board
        fen={game.fen}
        orientation={orientation}
        legalMoves={over ? [] : game.legalMoves()}
        lastMove={last ? { from: last.slice(0, 2), to: last.slice(2, 4) } : undefined}
        check={game.isCheck}
        interactive={!over}
        onMove={onMove}
        announcement={announcement}
      />
      <PlayerStrip color={strips.bottom} />
    </>
  );
}
