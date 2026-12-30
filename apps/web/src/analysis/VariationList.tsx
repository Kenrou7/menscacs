import {
  mainRows,
  toFigurine,
  treeLines,
  type CursorIntent,
  type LiveMove,
  type MoveToken,
  type LineItem,
  type VariationTree,
} from '@menscacs/core';
import { useEffect, useMemo, useRef } from 'react';
import { announceMove } from '../board/announce';
import { formatSpent } from '../game/clockDisplay';
import { CONTROLS } from '../game/MoveList';
import { replayIntent } from '../game/replay';
import { useI18n } from '../i18n';
import { ANALYSIS_IGNORED_TARGETS, variationNumber } from './keys';

interface VariationListProps {
  tree: VariationTree;
  /** Jugada mostrada (id del nodo). */
  currentId: string;
  onSelect: (id: string) => void;
  onIntent: (intent: CursorIntent) => void;
  /** Entra en la variante `n` de la jugada actual; `false` si no existe (la tecla no se toma). */
  onVariation: (n: number) => boolean;
  /** Jugadas reales de la partida: de ahí salen los tiempos que se muestran bajo cada una. */
  moves: readonly LiveMove[];
}

/** A partir de este nivel las ramas dejan de sangrarse más: en 360 px no quedaría lugar para las jugadas. */
const MAX_INDENT_DEPTH = 3;

/** Lista de jugadas en árbol: la partida va en columnas (número · blancas · negras) y cada rama cuelga entre filas, en un bloque con borde a la izquierda. */
export function VariationList({ tree, currentId, onSelect, onIntent, onVariation, moves }: VariationListProps) {
  const { t } = useI18n();
  const items = useMemo(() => treeLines(tree), [tree]);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      const target = event.target instanceof Element ? event.target : null;
      const modified = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
      const ignored = target?.closest(ANALYSIS_IGNORED_TARGETS) != null;
      const intent = replayIntent(event.key, ignored, modified);
      if (intent) {
        event.preventDefault();
        onIntent(intent);
        return;
      }
      const n = ignored ? null : variationNumber(event.key, modified);
      if (n !== null && onVariation(n)) event.preventDefault();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onIntent, onVariation]);

  // Mantiene a la vista la jugada actual dentro de la lista, sin mover la página ni dejarla bajo el encabezado fijo.
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !active) return;
    const head = list.querySelector<HTMLElement>('.var-head')?.offsetHeight ?? 0;
    if (active.offsetTop - head < list.scrollTop) list.scrollTop = active.offsetTop - head;
    else if (active.offsetTop + active.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = active.offsetTop + active.offsetHeight - list.clientHeight;
    }
  }, [currentId]);

  function button({ id, san, moveNumber, inGame, ply }: MoveToken) {
    const spoken = announceMove(san, t);
    const spent = inGame ? moves[ply - 1]?.spentMs : undefined;
    const label =
      spent === undefined
        ? t('analysis.moves.variation', { number: moveNumber, move: spoken })
        : t('analysis.moves.goto', { number: moveNumber, move: spoken, time: formatSpent(spent) });
    return (
      <button
        key={id}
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
    );
  }

  /** Jugada dentro de una variante: texto corrido, con su número cuando corresponde. */
  function move(token: MoveToken) {
    return (
      <span key={token.id} className="var-move">
        {token.showNumber && (
          <span className="var-number" aria-hidden="true">
            {token.moveNumber}
            {token.color === 'white' ? '.' : '…'}
          </span>
        )}
        {button(token)}
      </span>
    );
  }

  /** Lado vacío de una fila: "…" si la cortó un bloque de variantes, nada si es el final de la partida. */
  function gap(cut: boolean) {
    return (
      <span className="var-gap" aria-hidden="true">
        {cut ? '…' : ''}
      </span>
    );
  }

  function rows() {
    const list = mainRows(items);
    return list.map((row, index) =>
      row.kind === 'branches' ? (
        <div key={`b${index}`} className="var-branches">
          {row.lines.map((branch, i) => line(branch, 1, `l${i}`))}
        </div>
      ) : (
        <div key={`r${index}`} className="var-row">
          <span className="var-row-number" aria-hidden="true">
            {row.number}.
          </span>
          {row.white ? button(row.white) : gap(true)}
          {row.black ? button(row.black) : gap(index < list.length - 1)}
        </div>
      ),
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
          <div className="var-row var-head" aria-hidden="true">
            <span />
            <span>{t('player.white')}</span>
            <span>{t('player.black')}</span>
          </div>
          {rows()}
        </div>
      )}
    </section>
  );
}
