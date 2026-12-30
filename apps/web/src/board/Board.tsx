import type { LegalMove } from '@menscacs/core';
import { useEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { useI18n } from '../i18n';
import './board.css';
import { squareLabel } from './announce';
import { BoardSquare } from './BoardSquare';
import { fenTurn, findKing, paintRows, parseFen, type Orientation } from './geometry';
import {
  IDLE,
  legalTargets,
  promotionChoices,
  transition,
  type InteractionAction,
  type InteractionState,
  type MoveRequest,
} from './interaction';
import { keyIntent, moveFocus } from './keyboard';
import { PromotionPicker } from './PromotionPicker';
import { usePointerDrag } from './usePointerDrag';

export interface BoardProps {
  fen: string;
  orientation: Orientation;
  legalMoves: readonly LegalMove[];
  lastMove?: { from: string; to: string };
  /** El rey del bando que mueve está en jaque. */
  check?: boolean;
  interactive: boolean;
  onMove: (move: MoveRequest) => void;
  /** Texto de la última jugada para lectores de pantalla. */
  announcement?: string;
  /** Jugada anticipada pendiente: se resalta y cualquier toque o arrastre la cancela primero. */
  premove?: { from: string; to: string };
  onCancelPremove?: () => void;
  /** La página recorre jugadas con ←/→/Inicio/Fin: el tablero no los toma (mueve el foco con Mayús+←/→) para que no se los quede al tener el foco. */
  historyKeys?: boolean;
}

interface Store {
  fen: string;
  state: InteractionState;
}

/** Tablero reutilizable (jugar, mirar, analizar): solo vista; las jugadas las decide quien lo usa. */
export function Board({ fen, orientation, legalMoves, lastMove, check = false, interactive, onMove, announcement, premove, onCancelPremove, historyKeys = false }: BoardProps) {
  const { t } = useI18n();
  const boardRef = useRef<HTMLDivElement>(null);
  const pieces = useMemo(() => parseFen(fen), [fen]);
  const rows = useMemo(() => paintRows(orientation), [orientation]);
  const turn = fenTurn(fen);

  // La selección vale solo para la posición en la que se hizo. `latest` evita leer un estado viejo
  // cuando llegan dos eventos de puntero antes de volver a renderizar.
  const [store, setStore] = useState<Store>({ fen, state: IDLE });
  const latest = useRef(store);
  const state = store.fen === fen ? store.state : IDLE;
  const [focusSquare, setFocusSquare] = useState(orientation === 'white' ? 'e2' : 'e7');

  function dispatch(action: InteractionAction): void {
    const current = latest.current.fen === fen ? latest.current.state : IDLE;
    const result = transition(current, action, { legalMoves, enabled: interactive });
    latest.current = { fen, state: result.state };
    setStore(latest.current);
    if (result.move) onMove(result.move);
  }

  // Con una jugada anticipada puesta, tocar o arrastrar la cancela y sigue con normalidad.
  function cancelPremove(): void {
    if (premove) onCancelPremove?.();
  }

  // Botón derecho: cancela la selección y la jugada anticipada.
  function onContextMenu(e: MouseEvent<HTMLElement>): void {
    e.preventDefault();
    dispatch({ type: 'cancel' });
    onCancelPremove?.();
  }

  const { drag, handlers } = usePointerDrag({
    boardRef,
    orientation,
    enabled: interactive,
    canDrag: (square) => legalMoves.some((m) => m.from === square),
    onTap: (square) => {
      cancelPremove();
      dispatch({ type: 'tap', square });
    },
    onDragStart: (square) => {
      cancelPremove();
      dispatch({ type: 'dragStart', square });
    },
    onDrop: (square) => dispatch({ type: 'drop', square }),
  });

  const targets = new Map(legalTargets(state, legalMoves).map((x) => [x.square, x.capture]));
  const kingInCheck = check ? findKing(pieces, turn) : null;
  const choices = promotionChoices(state, legalMoves);
  // Al anticipar el turno es del rival: corona el color de la pieza que se mueve.
  const promotionColor = (state.kind === 'promoting' ? pieces.get(state.from)?.color : undefined) ?? turn;

  function focusCell(square: string): void {
    setFocusSquare(square);
    boardRef.current?.querySelector<HTMLElement>(`[data-square="${square}"]`)?.focus();
  }

  // Al cerrar el selector de coronación el foco vuelve al tablero.
  const wasPromoting = useRef(false);
  useEffect(() => {
    const promoting = state.kind === 'promoting';
    if (wasPromoting.current && !promoting) focusCell(focusSquare);
    wasPromoting.current = promoting;
    // Solo importa el cambio de estado; `focusCell` y `focusSquare` se leen al momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.kind]);

  function onFocus(e: FocusEvent<HTMLElement>): void {
    const square = (e.target as HTMLElement).closest<HTMLElement>('[data-square]')?.dataset.square;
    if (square) setFocusSquare(square);
  }

  function onKeyDown(e: KeyboardEvent<HTMLElement>): void {
    const next = moveFocus(focusSquare, e.key, orientation, { historyKeys, shift: e.shiftKey });
    if (next) {
      e.preventDefault();
      focusCell(next);
      return;
    }
    const intent = keyIntent(e.key);
    if (!intent) return;
    e.preventDefault();
    if (intent === 'cancel') onCancelPremove?.();
    else cancelPremove();
    dispatch(intent === 'activate' ? { type: 'tap', square: focusSquare } : { type: 'cancel' });
  }

  return (
    <div className="board-wrap">
      <div
        ref={boardRef}
        className="board"
        role="grid"
        aria-label={t('board.label')}
        data-orientation={orientation}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        onContextMenu={onContextMenu}
        {...handlers}
      >
        {rows.map((row) => (
          <div key={row[0]} role="row" className="board-row">
            {row.map((square) => {
              const hint = targets.get(square);
              const label = squareLabel(square, pieces.get(square), t);
              return (
                <BoardSquare
                  key={square}
                  square={square}
                  piece={pieces.get(square)}
                  orientation={orientation}
                  label={hint === undefined ? label : `${label}, ${t('board.square.legal')}`}
                  tabbable={square === focusSquare}
                  selected={state.kind !== 'idle' && state.from === square}
                  legal={hint === undefined ? null : hint ? 'capture' : 'move'}
                  lastMove={lastMove?.from === square || lastMove?.to === square}
                  check={kingInCheck === square}
                  premove={premove?.from === square || premove?.to === square}
                  drag={drag}
                />
              );
            })}
          </div>
        ))}
      </div>
      {state.kind === 'promoting' && (
        <PromotionPicker
          choices={choices}
          color={promotionColor}
          onChoose={(piece) => dispatch({ type: 'choosePromotion', piece })}
          onCancel={() => dispatch({ type: 'cancel' })}
        />
      )}
      <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
  );
}
