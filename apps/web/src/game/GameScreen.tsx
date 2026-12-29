import { Game, type ClientMessage, type Color } from '@menscacs/core';
import { useMemo, useState } from 'react';
import { announceMove } from '../board/announce';
import { Board } from '../board/Board';
import type { Orientation } from '../board/geometry';
import type { MoveRequest } from '../board/interaction';
import { PlayerStrip } from '../board/PlayerStrip';
import { stripColors } from '../board/strip';
import { useI18n } from '../i18n';
import { controlsFor } from './actions';
import { ConnectionBanner } from './ConnectionBanner';
import { FirstMoveNotice } from './FirstMoveNotice';
import { GameActions } from './GameActions';
import { GameClock } from './GameClock';
import { MoveList } from './MoveList';
import { viewIndex, type Viewing } from './replay';
import { errorKey, statusKey } from './status';
import type { LiveGame, Snapshot } from './useLiveGame';
import './game.css';

interface GameScreenProps {
  snapshot: Snapshot;
  /** Color de quien mira; `null` si solo mira. */
  mine: Color | null;
  live: LiveGame;
}

/** Pantalla de una partida en vivo: tablero con franjas y relojes, estado, acciones y jugadas. */
export function GameScreen({ snapshot, mine, live }: GameScreenProps) {
  const { t } = useI18n();
  const { view, positions } = snapshot;
  const [viewing, setViewing] = useState<Viewing>(null);
  const [flipped, setFlipped] = useState(false);
  const [offerDraw, setOfferDraw] = useState(false);

  const total = view.moves.length;
  const reviewing = viewing !== null;
  const controls = controlsFor(view, mine, reviewing);
  const orientation: Orientation = (mine === 'black') !== flipped ? 'black' : 'white';
  const strips = stripColors(orientation);

  const shown = viewing === null ? positions.at(-1) : positions[viewing];
  const fen = viewing === null ? view.fen : (shown?.fen ?? view.fen);
  const shownMove = view.moves[viewIndex(viewing, total) - 1];
  const legalMoves = useMemo(() => (controls.canMove ? Game.fromFen(view.fen).legalMoves() : []), [controls.canMove, view.fen]);

  function onMove(move: MoveRequest): void {
    const message: ClientMessage = { type: 'move', ...move, ...(offerDraw ? { offerDraw: true } : {}) };
    live.send(message);
    setOfferDraw(false);
  }

  function strip(color: Color) {
    return (
      <PlayerStrip color={color} player={view.players[color] ?? undefined}>
        <GameClock snapshot={snapshot} color={color} />
      </PlayerStrip>
    );
  }

  return (
    <div className="game-layout">
      <div className="game-info">
        <h1>{t('page.game.title')}</h1>
        <p className="game-status" data-testid="game-status" role="status">
          {t(statusKey(view, mine))}
        </p>
        <FirstMoveNotice snapshot={snapshot} />
        <ConnectionBanner status={live.status} restored={live.restored} />
        {live.error && (
          <p className="error" role="alert" data-testid="game-error">
            {t(errorKey(live.error.code))}
          </p>
        )}
        {reviewing && (
          <div className="notice" data-testid="review-notice">
            <p>{t('game.review.notice')}</p>
            <button type="button" className="button" onClick={() => setViewing(null)}>
              {t('game.review.back')}
            </button>
          </div>
        )}
      </div>
      <div className="game-board">
        {strip(strips.top)}
        <Board
          fen={fen}
          orientation={orientation}
          legalMoves={legalMoves}
          {...(shown?.lastMove ? { lastMove: shown.lastMove } : {})}
          check={viewing === null ? view.isCheck : (shown?.check ?? false)}
          interactive={controls.canMove && !live.pending}
          onMove={onMove}
          announcement={shownMove ? announceMove(shownMove.san, t) : ''}
        />
        {strip(strips.bottom)}
      </div>
      <div className="game-side">
        <div className="board-controls">
          <button type="button" className="button secondary" onClick={() => setFlipped(!flipped)}>
            {t('board.flip')}
          </button>
        </div>
        <GameActions controls={controls} offerDraw={offerDraw} onOfferDraw={setOfferDraw} send={live.send} />
        <MoveList moves={view.moves} viewing={viewing} onViewing={setViewing} />
      </div>
    </div>
  );
}
