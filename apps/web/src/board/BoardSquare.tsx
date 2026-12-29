import { PieceIcon } from './PieceIcon';
import { fileLabel, isDarkSquare, pieceCode, rankLabel, type Orientation, type Piece } from './geometry';
import type { DragState } from './usePointerDrag';

interface Props {
  square: string;
  piece: Piece | undefined;
  orientation: Orientation;
  label: string;
  tabbable: boolean;
  selected: boolean;
  /** `capture` dibuja un anillo; `move` un punto. */
  legal: 'move' | 'capture' | null;
  lastMove: boolean;
  check: boolean;
  premove: boolean;
  drag: DragState | null;
}

const flag = (on: boolean): 'true' | undefined => (on ? 'true' : undefined);

export function BoardSquare({ square, piece, orientation, label, tabbable, selected, legal, lastMove, check, premove, drag }: Props) {
  const file = fileLabel(square, orientation);
  const rank = rankLabel(square, orientation);
  const dragged = drag?.square === square ? drag : null;

  return (
    <div
      role="gridcell"
      className="board-square"
      tabIndex={tabbable ? 0 : -1}
      aria-label={label}
      aria-selected={selected}
      data-square={square}
      data-piece={piece ? pieceCode(piece) : undefined}
      data-dark={flag(isDarkSquare(square))}
      data-selected={flag(selected)}
      data-legal={legal ?? undefined}
      data-last-move={flag(lastMove)}
      data-check={flag(check)}
      data-premove={flag(premove)}
      data-dragging={flag(dragged !== null)}
    >
      {legal && <span className="board-hint" aria-hidden="true" />}
      {piece && (
        <span className="board-piece" style={dragged ? { transform: `translate(${dragged.dx}px, ${dragged.dy}px)` } : undefined}>
          <PieceIcon piece={piece} />
        </span>
      )}
      {rank && (
        <span className="board-coord board-rank" aria-hidden="true">
          {rank}
        </span>
      )}
      {file && (
        <span className="board-coord board-file" aria-hidden="true">
          {file}
        </span>
      )}
    </div>
  );
}
