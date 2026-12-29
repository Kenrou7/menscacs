import { toFigurine, type LiveMove } from '@menscacs/core';
import { useEffect, useRef } from 'react';
import { announceMove } from '../board/announce';
import { useI18n, type MessageKey } from '../i18n';
import { formatSpent } from './clockDisplay';
import { applyIntent, goTo, replayIntent, viewIndex, type ReplayIntent, type Viewing } from './replay';

interface MoveListProps {
  moves: readonly LiveMove[];
  viewing: Viewing;
  onViewing: (viewing: Viewing) => void;
  /** Muestra bajo cada jugada lo que tardó; solo en la revisión de una partida terminada. */
  showTimes?: boolean;
}

export const CONTROLS: readonly { intent: ReplayIntent; label: MessageKey; glyph: string }[] = [
  { intent: 'start', label: 'game.moves.start', glyph: '⏮' },
  { intent: 'prev', label: 'game.moves.prev', glyph: '←' },
  { intent: 'next', label: 'game.moves.next', glyph: '→' },
  { intent: 'end', label: 'game.moves.end', glyph: '⏭' },
];

/** El tablero y los campos de texto ya usan las flechas; un diálogo abierto también las captura. */
export const OWN_KEYS = 'input, textarea, select, [role="grid"], [contenteditable="true"], dialog[open]';

/** Lista de jugadas por pares, con botones para repasar. Nada de esto toca el servidor. */
export function MoveList({ moves, viewing, onViewing, showTimes = false }: MoveListProps) {
  const { t } = useI18n();
  const total = moves.length;
  const current = viewIndex(viewing, total);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      const target = event.target instanceof Element ? event.target : null;
      const modified = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
      const intent = replayIntent(event.key, target?.closest(OWN_KEYS) != null, modified);
      if (!intent) return;
      event.preventDefault();
      onViewing(applyIntent(intent, viewing, total));
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [viewing, total, onViewing]);

  // Mantiene a la vista la jugada actual dentro de la lista, sin mover la página.
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !active) return;
    if (active.offsetTop < list.scrollTop) list.scrollTop = active.offsetTop;
    else if (active.offsetTop + active.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = active.offsetTop + active.offsetHeight - list.clientHeight;
    }
  }, [current, total]);

  const rows: number[] = [];
  for (let i = 0; i < total; i += 2) rows.push(i);

  function cell(index: number) {
    const move = moves[index];
    if (!move) return <span />;
    const ply = index + 1;
    const number = Math.floor(index / 2) + 1;
    return (
      <button
        type="button"
        className="move-button"
        data-ply={ply}
        aria-current={current === ply ? 'true' : undefined}
        aria-label={
          showTimes
            ? t('analysis.moves.goto', { number, move: announceMove(move.san, t), time: formatSpent(move.spentMs) })
            : t('game.moves.goto', { number, move: announceMove(move.san, t) })
        }
        onClick={() => onViewing(goTo(ply, total))}
      >
        {toFigurine(move.san)}
        {showTimes && (
          <span className="move-time" data-testid="move-time">
            {formatSpent(move.spentMs)}
          </span>
        )}
      </button>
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
            disabled={total === 0}
            onClick={() => onViewing(applyIntent(intent, viewing, total))}
          >
            <span aria-hidden="true">{glyph}</span>
          </button>
        ))}
      </div>
      {total === 0 ? (
        <p className="hint">{t('game.moves.empty')}</p>
      ) : (
        <ol className="move-rows" ref={listRef}>
          {rows.map((index) => (
            <li key={index} className="move-row">
              <span className="move-number">{index / 2 + 1}.</span>
              {cell(index)}
              {cell(index + 1)}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
