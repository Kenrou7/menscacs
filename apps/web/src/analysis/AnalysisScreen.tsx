import { type Color, type LiveGameView } from '@menscacs/core';
import { useMemo, useState } from 'react';
import { announceMove } from '../board/announce';
import { Board } from '../board/Board';
import type { Orientation } from '../board/geometry';
import { PlayerStrip } from '../board/PlayerStrip';
import { stripColors } from '../board/strip';
import { formatClock } from '../game/clockDisplay';
import { MoveList } from '../game/MoveList';
import { extendPositions, viewIndex, type Viewing } from '../game/replay';
import { resultKey } from '../game/status';
import { clockLabel } from '../play/form';
import { useI18n } from '../i18n';
import { clocksAt } from './clocks';
import { PgnExport } from './PgnExport';
import { useSwipe } from './useSwipe';
import '../game/game.css';
import './analysis.css';

interface AnalysisScreenProps {
  view: LiveGameView;
  /** Color de quien mira; `null` si no jugó. */
  mine: Color | null;
}

/** Revisión de una partida terminada: tablero sin jugar, jugadas con sus tiempos y exportación del PGN. */
export function AnalysisScreen({ view, mine }: AnalysisScreenProps) {
  const { t } = useI18n();
  const [viewing, setViewing] = useState<Viewing>(null);
  const [flipped, setFlipped] = useState(false);
  const positions = useMemo(() => extendPositions([], view.moves), [view.moves]);

  const total = view.moves.length;
  const index = viewIndex(viewing, total);
  const shown = positions[index];
  const shownMove = view.moves[index - 1];
  const orientation: Orientation = (mine === 'black') !== flipped ? 'black' : 'white';
  const strips = stripColors(orientation);
  const clocks = clocksAt(view, index);
  const swipe = useSwipe(viewing, total, setViewing);
  const result = resultKey(view);

  function strip(color: Color) {
    return (
      <PlayerStrip color={color} player={view.players[color] ?? undefined}>
        <span
          className="game-clock"
          role="timer"
          aria-label={t('analysis.clock', { time: formatClock(clocks[color]) })}
          data-testid={`clock-${color}`}
        >
          {formatClock(clocks[color])}
        </span>
      </PlayerStrip>
    );
  }

  return (
    <div className="game-layout">
      <div className="game-info">
        <h1>{t('page.analysis.title')}</h1>
        {result && (
          <p className="game-status" data-testid="analysis-result">
            {t(result)}
          </p>
        )}
        <p className="hint" data-testid="analysis-rhythm">
          {t('analysis.rhythm', { label: clockLabel(view.timeControl) })}
        </p>
      </div>
      <div className="game-board analysis-swipe" {...swipe}>
        {strip(strips.top)}
        <Board
          fen={shown?.fen ?? view.fen}
          orientation={orientation}
          legalMoves={[]}
          {...(shown?.lastMove ? { lastMove: shown.lastMove } : {})}
          check={shown?.check ?? false}
          interactive={false}
          onMove={() => undefined}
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
        <MoveList moves={view.moves} viewing={viewing} onViewing={setViewing} showTimes />
        <PgnExport view={view} />
      </div>
    </div>
  );
}
