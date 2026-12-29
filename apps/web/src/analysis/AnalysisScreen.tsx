import {
  deleteVariation,
  Game,
  gameAncestor,
  lineThrough,
  pathTo,
  playMove,
  ROOT_ID,
  selectNode,
  stepCursor,
  type Color,
  type Cursor,
  type CursorIntent,
  type LiveGameView,
  type SavedAnalysis,
  type TreeNode,
  type VariationTree,
} from '@menscacs/core';
import { useCallback, useMemo, useState } from 'react';
import { announceMove } from '../board/announce';
import { Board } from '../board/Board';
import type { Orientation } from '../board/geometry';
import type { MoveRequest } from '../board/interaction';
import { PlayerStrip } from '../board/PlayerStrip';
import { stripColors } from '../board/strip';
import { formatClock } from '../game/clockDisplay';
import { resultKey } from '../game/status';
import { rhythmLabel } from '../play/rhythm';
import { useI18n } from '../i18n';
import { clocksAt } from './clocks';
import { PgnExport } from './PgnExport';
import { SaveStatus, type StorageMode } from './SaveStatus';
import { initialTree, useAnalysisSave } from './useAnalysisSave';
import { useSwipe } from './useSwipe';
import { VariationList } from './VariationList';
import '../game/game.css';
import './analysis.css';

interface AnalysisScreenProps {
  view: LiveGameView;
  /** Color de quien mira; `null` si no jugó. */
  mine: Color | null;
  /** Lo guardado por quien mira (`null` si no hay), y dónde se guarda lo que haga ahora. */
  saved: SavedAnalysis | null;
  storage: StorageMode;
}

/** Cursor parado en la última jugada de la partida: así se abre la revisión, en la posición final. */
function endOfGame(tree: VariationTree): Cursor {
  const last = lineThrough(tree, ROOT_ID).at(-1) as string;
  return { current: last, tip: last };
}

/** Revisión de una partida terminada: tablero para probar variantes, jugadas con sus tiempos y exportación del PGN. */
export function AnalysisScreen({ view, mine, saved, storage }: AnalysisScreenProps) {
  const { t } = useI18n();
  const [tree, setTree] = useState(() => initialTree(view.moves, saved));
  const saveStatus = useAnalysisSave(view.id, tree, storage === 'account');
  const [cursor, setCursor] = useState(() => endOfGame(tree));
  const [flipped, setFlipped] = useState(false);

  const node = tree.nodes[cursor.current] as TreeNode;
  const position = useMemo(() => Game.fromFen(node.fen), [node.fen]);
  const over = position.result !== null;
  const legalMoves = useMemo(() => (over ? [] : position.legalMoves()), [position, over]);
  // En la partida real el reloj sale de los datos guardados; en una variante no hay reloj que mostrar.
  const clocks = node.inGame ? clocksAt(view, pathTo(tree, node.id).length - 1) : null;
  const orientation: Orientation = (mine === 'black') !== flipped ? 'black' : 'white';
  const strips = stripColors(orientation);
  const result = resultKey(view);

  const onIntent = useCallback(
    (intent: CursorIntent) => setCursor((current) => stepCursor(tree, current, intent)),
    [tree],
  );
  const swipe = useSwipe(onIntent);

  function onMove(move: MoveRequest): void {
    const played = playMove(tree, node.id, move);
    setTree(played.tree);
    setCursor({ current: played.id, tip: played.id });
  }

  function removeVariation(): void {
    const removed = deleteVariation(tree, node.id);
    setTree(removed.tree);
    setCursor({ current: removed.id, tip: removed.id });
  }

  function backToGame(): void {
    setCursor(selectNode(tree, cursor, gameAncestor(tree, node.id)));
  }

  function strip(color: Color) {
    return (
      <PlayerStrip color={color} player={view.players[color] ?? undefined}>
        {clocks && (
          <span
            className="game-clock"
            role="timer"
            aria-label={t('analysis.clock', { time: formatClock(clocks[color]) })}
            data-testid={`clock-${color}`}
          >
            {formatClock(clocks[color])}
          </span>
        )}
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
          {t('analysis.rhythm', { label: rhythmLabel(view.timeControl, t) })}
        </p>
      </div>
      <div className="game-board analysis-swipe" {...swipe}>
        {strip(strips.top)}
        <Board
          fen={node.fen}
          orientation={orientation}
          legalMoves={legalMoves}
          {...(node.uci ? { lastMove: { from: node.uci.slice(0, 2), to: node.uci.slice(2, 4) } } : {})}
          check={position.isCheck}
          interactive={!over}
          onMove={onMove}
          announcement={node.san ? announceMove(node.san, t) : ''}
        />
        {strip(strips.bottom)}
      </div>
      <div className="game-side">
        <div className="board-controls">
          <button type="button" className="button secondary" onClick={() => setFlipped(!flipped)}>
            {t('board.flip')}
          </button>
        </div>
        <p className="hint">{t('analysis.variation.hint')}</p>
        <SaveStatus gameId={view.id} mode={storage} status={saveStatus} />
        {!node.inGame && (
          <div className="board-controls" role="group" aria-label={t('analysis.variation.actions')}>
            <button type="button" className="button secondary" onClick={backToGame}>
              {t('analysis.variation.back')}
            </button>
            <button type="button" className="button secondary" onClick={removeVariation}>
              {t('analysis.variation.delete')}
            </button>
          </div>
        )}
        <VariationList
          tree={tree}
          cursor={cursor}
          moves={view.moves}
          onSelect={(id) => setCursor(selectNode(tree, cursor, id))}
          onIntent={onIntent}
        />
        <PgnExport view={view} />
      </div>
    </div>
  );
}
