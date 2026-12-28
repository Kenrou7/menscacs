import type { Color, PromotionPiece } from '@menscacs/core';
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { useI18n } from '../i18n';
import { pieceName } from './announce';
import { PieceIcon } from './PieceIcon';

interface Props {
  choices: PromotionPiece[];
  color: Color;
  onChoose: (piece: PromotionPiece) => void;
  onCancel: () => void;
}

/** Selector de pieza al coronar: foco atrapado entre sus botones, Escape cancela. */
export function PromotionPicker({ choices, color, onChoose, onCancel }: Props) {
  const { t } = useI18n();
  const group = useRef<HTMLDivElement>(null);

  useEffect(() => {
    group.current?.querySelector('button')?.focus();
  }, []);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
      return;
    }
    const buttons = [...(group.current?.querySelectorAll('button') ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key] ?? (e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0);
    if (step === 0 || buttons.length === 0) return;
    e.preventDefault();
    buttons[(index + step + buttons.length) % buttons.length]?.focus();
  }

  return (
    <div className="board-promotion-backdrop" onClick={onCancel} role="presentation">
      <div
        ref={group}
        className="board-promotion"
        role="group"
        aria-label={t('board.promotion.title')}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <p className="board-promotion-title">{t('board.promotion.title')}</p>
        <div className="board-promotion-choices">
          {choices.map((piece) => (
            <button key={piece} type="button" className="board-promotion-choice" data-promotion={piece} onClick={() => onChoose(piece)}>
              <PieceIcon piece={{ color, type: piece }} />
              <span className="visually-hidden">{pieceName(piece, t)}</span>
            </button>
          ))}
        </div>
        <button type="button" className="button secondary" onClick={onCancel}>
          {t('board.promotion.cancel')}
        </button>
      </div>
    </div>
  );
}
