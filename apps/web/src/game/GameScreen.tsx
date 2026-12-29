import type { ClientMessage, Color } from '@menscacs/core';
import { useState } from 'react';
import { announceMove } from '../board/announce';
import { Board } from '../board/Board';
import type { Orientation } from '../board/geometry';
import type { MoveRequest } from '../board/interaction';
import { PlayerStrip } from '../board/PlayerStrip';
import { stripColors } from '../board/strip';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { SoundToggle } from '../sound/SoundToggle';
import { GameBanner } from '../tournament/GameBanner';
import { GameSounds } from '../sound/GameSounds';
import { canAnalyze, canRematch, controlsFor, isOngoingCorrespondence } from './actions';
import { ConnectionBanner } from './ConnectionBanner';
import { FirstMoveNotice } from './FirstMoveNotice';
import { GameActions } from './GameActions';
import { GameClock } from './GameClock';
import { GameDeadline } from './GameDeadline';
import { MoveConfirm } from './MoveConfirm';
import { MoveList } from './MoveList';
import { RematchButton } from './RematchButton';
import { viewIndex, type Viewing } from './replay';
import { errorKey, statusKey } from './status';
import type { LiveGame, Snapshot } from './useLiveGame';
import { usePremove } from './usePremove';
import { useTentativeMove } from './useTentativeMove';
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
  const shownMove = view.moves[viewIndex(viewing, total) - 1];

  function sendMove(move: MoveRequest): void {
    const message: ClientMessage = { type: 'move', ...move, ...(offerDraw ? { offerDraw: true } : {}) };
    live.send(message);
    setOfferDraw(false);
  }

  const correspondence = view.timeControl.kind === 'correspondence';
  const early = usePremove({ view, mine, reviewing, pending: live.pending, controls, sendMove });
  const confirming = useTentativeMove({ view, enabled: correspondence && controls.canMove, sendMove });
  const { tentative } = confirming;
  const onMove = controls.canMove ? (correspondence ? confirming.propose : sendMove) : early.set;
  // Con una jugada tentativa se ve la posición que quedaría, no la real.
  const board = tentative
    ? { fen: tentative.fen, lastMove: tentative.lastMove, check: tentative.check }
    : {
        fen: viewing === null ? view.fen : (shown?.fen ?? view.fen),
        lastMove: shown?.lastMove,
        check: viewing === null ? view.isCheck : (shown?.check ?? false),
      };

  function strip(color: Color) {
    return (
      <PlayerStrip color={color} player={view.players[color] ?? undefined}>
        {correspondence ? <GameDeadline snapshot={snapshot} color={color} /> : <GameClock snapshot={snapshot} color={color} />}
      </PlayerStrip>
    );
  }

  return (
    <div className="game-layout">
      <GameSounds snapshot={snapshot} mine={mine} />
      <div className="game-info">
        <h1>{t('page.game.title')}</h1>
        <p className="game-status" data-testid="game-status" role="status">
          {t(statusKey(view, mine))}
        </p>
        {mine === null && view.status === 'started' && (
          <p className="notice" data-testid="spectator-notice">
            {t('game.spectator.notice')}
          </p>
        )}
        <GameBanner view={view} isPlayer={mine !== null} />
        <FirstMoveNotice snapshot={snapshot} />
        <ConnectionBanner status={live.status} restored={live.restored} />
        {live.error && (
          <p className="error" role="alert" data-testid="game-error">
            {t(errorKey(live.error.code))}
          </p>
        )}
        {early.premove && (
          <div className="notice" data-testid="premove-notice">
            <p>{t('game.premove.set', { from: early.premove.from, to: early.premove.to })}</p>
            <button type="button" className="button secondary" onClick={early.cancel}>
              {t('game.premove.cancel')}
            </button>
          </div>
        )}
        {tentative && (
          <MoveConfirm
            tentative={tentative}
            disabled={live.pending}
            onConfirm={confirming.confirm}
            onCancel={confirming.cancel}
          />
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
          fen={board.fen}
          orientation={orientation}
          legalMoves={early.legalMoves}
          {...(board.lastMove ? { lastMove: board.lastMove } : {})}
          check={board.check}
          interactive={(controls.canMove && !live.pending && !tentative) || early.canPremove}
          onMove={onMove}
          {...(early.premove ? { premove: early.premove } : {})}
          onCancelPremove={early.cancel}
          announcement={shownMove ? announceMove(shownMove.san, t) : ''}
        />
        {strip(strips.bottom)}
      </div>
      <div className="game-side">
        <div className="board-controls">
          <button type="button" className="button secondary" onClick={() => setFlipped(!flipped)}>
            {t('board.flip')}
          </button>
          <SoundToggle />
          {canRematch(view, mine) && <RematchButton gameId={view.id} />}
          {canAnalyze(view) && (
            <Link
              to={`/game/${encodeURIComponent(view.id)}/analysis`}
              className="button secondary"
              data-testid="analysis-link"
              {...(isOngoingCorrespondence(view) ? { target: '_blank', rel: 'noopener' } : {})}
            >
              {t(isOngoingCorrespondence(view) ? 'game.analysis.aside' : 'game.analysis.link')}
            </Link>
          )}
        </div>
        <GameActions controls={controls} offerDraw={offerDraw} onOfferDraw={setOfferDraw} send={live.send} />
        <MoveList moves={view.moves} viewing={viewing} onViewing={setViewing} />
      </div>
    </div>
  );
}
