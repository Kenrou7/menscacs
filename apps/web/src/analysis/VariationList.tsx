import {
  toFigurine,
  treeLines,
  type Cursor,
  type CursorIntent,
  type LiveMove,
  type MoveToken,
  type LineItem,
  type VariationTree,
} from '@menscacs/core';
import { useEffect, useMemo, useRef } from 'react';
import { announceMove } from '../board/announce';
import { formatSpent } from '../game/clockDisplay';
import { CONTROLS, OWN_KEYS } from '../game/MoveList';
import { replayIntent } from '../game/replay';
import { useI18n } from '../i18n';

interface VariationListProps {
  tree: VariationTree;
  cursor: Cursor;
  onSelect: (id: string) => void;
  onIntent: (intent: CursorIntent) => void;
  /** Jugadas reales de la partida: de ahí salen los tiempos que se muestran bajo cada una. */
  moves: readonly LiveMove[];
}

/** A partir de este nivel las ramas dejan de sangrarse más: en 360 px no quedaría lugar para las jugadas. */
const MAX_INDENT_DEPTH = 3;

/** Lista de jugadas en árbol: la partida corre en línea y cada rama cuelga en un bloque con borde a la izquierda. */
export function VariationList({ tree, cursor, onSelect, onIntent, moves }: VariationListProps) {
  const { t } = useI18n();
  const items = useMemo(() => treeLines(tree), [tree]);
  const listRef = useRef<HTMLDivElement>(null);
  const currentId = cursor.current;

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      const target = event.target instanceof Element ? event.target : null;
      const modified = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
      const intent = replayIntent(event.key, target?.closest(OWN_KEYS) != null, modified);
      if (!intent) return;
      event.preventDefault();
      onIntent(intent);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onIntent]);

  // Mantiene a la vista la jugada actual dentro de la lista, sin mover la página.
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !active) return;
    if (active.offsetTop < list.scrollTop) list.scrollTop = active.offsetTop;
    else if (active.offsetTop + active.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = active.offsetTop + active.offsetHeight - list.clientHeight;
    }
  }, [currentId]);

  function move({ id, san, moveNumber, color, inGame, showNumber, ply }: MoveToken) {
    const spoken = announceMove(san, t);
    const spent = inGame ? moves[ply - 1]?.spentMs : undefined;
    const label =
      spent === undefined
        ? t('analysis.moves.variation', { number: moveNumber, move: spoken })
        : t('analysis.moves.goto', { number: moveNumber, move: spoken, time: formatSpent(spent) });
    return (
      <span key={id} className="var-move">
        {showNumber && (
          <span className="var-number" aria-hidden="true">
            {moveNumber}
            {color === 'white' ? '.' : '…'}
          </span>
        )}
        <button
          type="button"
          className="move-button var-button"
          data-node-id={id}
          data-variation={inGame ? undefined : 'true'}
          {...(inGame ? { 'data-ply': ply } : {})}
          aria-current={currentId === id ? 'true' : undefined}
          aria-label={label}
          onClick={() => onSelect(id)}
        >
          {toFigurine(san)}
          {spent !== undefined && (
            <span className="move-time" data-testid="move-time">
              {formatSpent(spent)}
            </span>
          )}
        </button>
      </span>
    );
  }

  function line(list: LineItem[], depth: number, key: string) {
    return (
      <div key={key} className="var-line">
        {list.map((item, index) =>
          item.kind === 'move' ? (
            move(item.move)
          ) : (
            <div key={`b${index}`} className="var-branches" data-capped={depth >= MAX_INDENT_DEPTH ? 'true' : undefined}>
              {item.lines.map((branch, i) => line(branch, depth + 1, `l${i}`))}
            </div>
          ),
        )}
      </div>
    );
  }

  return (
    <section className="move-list" aria-labelledby="move-list-title">
      <h2 id="move-list-title">{t('game.moves.title')}</h2>
      <div className="move-controls" role="group" aria-label={t('game.moves.controls')}>
        {CONTROLS.map(({ intent, label, glyph }) => (
          <button
            key={intent}
            type="button"
            className="button secondary"
            aria-label={t(label)}
            disabled={items.length === 0}
            onClick={() => onIntent(intent)}
          >
            <span aria-hidden="true">{glyph}</span>
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <p className="hint">{t('game.moves.empty')}</p>
      ) : (
        <div className="var-rows" ref={listRef}>
          {line(items, 0, 'main')}
        </div>
      )}
    </section>
  );
}
