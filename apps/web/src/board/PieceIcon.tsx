import { pieceCode, type Piece } from './geometry';

/**
 * Ruta del SVG de la pieza, servido desde `public/pieces/`: juego Cburnett,
 * bajo licencia BSD (ver `public/pieces/LICENSE.md`).
 */
export function pieceSrc(piece: Piece): string {
  return `/pieces/${pieceCode(piece)}.svg`;
}

export function PieceIcon({ piece }: { piece: Piece }) {
  // El nombre de la pieza lo anuncia la casilla o el botón: la imagen es decorativa.
  return <img className="piece" src={pieceSrc(piece)} alt="" draggable={false} />;
}
