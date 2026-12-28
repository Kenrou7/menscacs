import type { MessageKey, TranslateParams } from '../i18n';
import type { Piece } from './geometry';

export type Translate = (key: MessageKey, params?: TranslateParams) => string;

const SAN_PATTERN = /^([KQRBN])?[a-h]?[1-8]?(x)?([a-h][1-8])(?:=([QRBN]))?/;

const PIECE_KEYS: Record<string, MessageKey> = {
  p: 'announce.piece.p',
  n: 'announce.piece.n',
  b: 'announce.piece.b',
  r: 'announce.piece.r',
  q: 'announce.piece.q',
  k: 'announce.piece.k',
};

export const pieceName = (letter: string, t: Translate): string =>
  t(PIECE_KEYS[letter.toLowerCase()] ?? 'announce.piece.p');

function suffix(san: string, t: Translate): string {
  if (san.includes('#')) return `, ${t('announce.checkmate')}`;
  if (san.includes('+')) return `, ${t('announce.check')}`;
  return '';
}

/** Texto para lectores de pantalla a partir del SAN: "Caballo a f3", "Enroque corto, jaque". */
export function announceMove(san: string, t: Translate): string {
  const end = suffix(san, t);
  if (san.startsWith('O-O-O')) return `${t('announce.castleLong')}${end}`;
  if (san.startsWith('O-O')) return `${t('announce.castleShort')}${end}`;

  const match = SAN_PATTERN.exec(san);
  if (!match) return san;
  const [, letter, capture, square, promotion] = match;
  const piece = pieceName(letter ?? 'p', t);
  let text = t(capture ? 'announce.capture' : 'announce.move', { piece, square: square ?? '' });
  if (promotion) text += ` ${t('announce.promotes', { piece: pieceName(promotion, t).toLowerCase() })}`;
  return `${text}${end}`;
}

/** Nombre accesible de una casilla: "e4, peón blanco" o "e4, vacía". */
export function squareLabel(square: string, piece: Piece | undefined, t: Translate): string {
  if (!piece) return t('board.square.empty', { square });
  const name = t(`board.piece.${piece.color === 'white' ? 'w' : 'b'}${piece.type}` as MessageKey);
  return t('board.square.piece', { square, piece: name });
}
