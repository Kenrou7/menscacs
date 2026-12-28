import { describe, expect, it } from 'vitest';
import { translate, type Locale } from '../i18n';
import { announceMove, squareLabel, type Translate } from './announce';

const tr = (locale: Locale): Translate => (key, params) => translate(locale, key, params);
const es = tr('es');
const en = tr('en');

describe('announceMove', () => {
  it.each([
    ['Nf3', 'Caballo a f3', 'Knight to f3'],
    ['e4', 'Peón a e4', 'Pawn to e4'],
    ['Bxe5+', 'Alfil captura en e5, jaque', 'Bishop captures on e5, check'],
    ['exd5', 'Peón captura en d5', 'Pawn captures on d5'],
    ['Nbd7', 'Caballo a d7', 'Knight to d7'],
    ['R1a3', 'Torre a a3', 'Rook to a3'],
    ['O-O', 'Enroque corto', 'Kingside castling'],
    ['O-O-O', 'Enroque largo', 'Queenside castling'],
    ['O-O+', 'Enroque corto, jaque', 'Kingside castling, check'],
    ['e8=Q+', 'Peón a e8 corona dama, jaque', 'Pawn to e8 promotes to queen, check'],
    ['e8=Q#', 'Peón a e8 corona dama, jaque mate', 'Pawn to e8 promotes to queen, checkmate'],
    ['dxc8=N', 'Peón captura en c8 corona caballo', 'Pawn captures on c8 promotes to knight'],
    ['Qh5#', 'Dama a h5, jaque mate', 'Queen to h5, checkmate'],
  ])('%s', (san, spanish, english) => {
    expect(announceMove(san, es)).toBe(spanish);
    expect(announceMove(san, en)).toBe(english);
  });

  it('devuelve el SAN tal cual si no lo entiende', () => {
    expect(announceMove('???', es)).toBe('???');
  });
});

describe('squareLabel', () => {
  it('nombra la pieza y el color o dice vacía', () => {
    expect(squareLabel('e4', { color: 'white', type: 'p' }, es)).toBe('e4, peón blanco');
    expect(squareLabel('d8', { color: 'black', type: 'q' }, es)).toBe('d8, dama negra');
    expect(squareLabel('e4', undefined, es)).toBe('e4, vacía');
    expect(squareLabel('g1', { color: 'white', type: 'n' }, en)).toBe('g1, white knight');
    expect(squareLabel('e4', undefined, en)).toBe('e4, empty');
  });
});
