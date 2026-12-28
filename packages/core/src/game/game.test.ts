import { describe, expect, it } from 'vitest';
import { Game } from './game';
import { GameRuleError } from './errors';

const SHUFFLE = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];
const cycles = (n: number): string[] => Array.from({ length: n }, () => SHUFFLE).flat();

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    if (e instanceof GameRuleError) return e.code;
    throw e;
  }
  return undefined;
}

describe('final de partida por reglas', () => {
  it('jaque mate del loco: ganan las negras', () => {
    const game = Game.fromMoves(['f3', 'e5', 'g4', 'Qh4#']);
    expect(game.result).toEqual({ winner: 'black', reason: 'checkmate' });
    expect(game.isCheck).toBe(true);
  });

  it('ahogado', () => {
    const game = Game.fromMoves(
      'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6'.split(' '),
    );
    expect(game.result).toEqual({ winner: null, reason: 'stalemate' });
  });

  it('material insuficiente: rey contra rey tras una captura', () => {
    const game = Game.fromFen('4k3/8/8/8/8/8/4p3/4K3 w - - 0 1');
    expect(game.result).toBeNull();
    game.move('Kxe2');
    expect(game.result).toEqual({ winner: null, reason: 'insufficient_material' });
  });

  it('material insuficiente: rey y alfil contra rey', () => {
    const game = Game.fromFen('4k3/8/8/8/8/8/4r3/4KB2 w - - 0 1');
    game.move('Bxe2');
    expect(game.result?.reason).toBe('insufficient_material');
  });

  it('actuar tras el final tira game_over', () => {
    const game = Game.fromMoves(['f3', 'e5', 'g4', 'Qh4#']);
    expect(codeOf(() => game.move('a3'))).toBe('game_over');
    expect(codeOf(() => game.resign('white'))).toBe('game_over');
    expect(codeOf(() => game.flagFall('white'))).toBe('game_over');
    expect(codeOf(() => game.claimDraw('white'))).toBe('game_over');
    expect(codeOf(() => game.acceptDraw('white'))).toBe('game_over');
  });
});

describe('jugadas', () => {
  it('una jugada ilegal tira illegal_move y no cambia la posición', () => {
    const game = new Game();
    const before = game.fen;
    expect(codeOf(() => game.move('e5'))).toBe('illegal_move');
    expect(codeOf(() => game.move({ from: 'e2', to: 'e5' }))).toBe('illegal_move');
    expect(game.fen).toBe(before);
    expect(game.history).toHaveLength(0);
  });

  it('enroque corto y largo en SAN', () => {
    const short = Game.fromMoves('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O'.split(' '));
    expect(short.history.at(-1)?.uci).toBe('e1g1');
    const long = Game.fromMoves('d4 d5 Nc3 Nc6 Bf4 Bf5 Qd2 Qd7 O-O-O'.split(' '));
    expect(long.history.at(-1)?.uci).toBe('e1c1');
  });

  it('enroque con origen y destino', () => {
    const game = Game.fromMoves('e4 e5 Nf3 Nc6 Bc4 Bc5'.split(' '));
    const rec = game.move({ from: 'e1', to: 'g1' });
    expect(rec.san).toBe('O-O');
    expect(rec.color).toBe('white');
  });

  it('captura al paso', () => {
    const game = Game.fromMoves('e4 a6 e5 d5 exd6'.split(' '));
    expect(game.history.at(-1)?.san).toBe('exd6');
    expect(game.fen.split(' ')[0]).toBe('rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR');
  });

  it('coronación con elección de pieza, incluida la subpromoción', () => {
    const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 1';
    const options = Game.fromFen(fen)
      .legalMovesFrom('a7')
      .map((m) => m.promotion)
      .sort();
    expect(options).toEqual(['b', 'n', 'q', 'r']);
    const knight = Game.fromFen(fen);
    expect(knight.move({ from: 'a7', to: 'a8', promotion: 'n' }).san).toBe('a8=N');
    const queen = Game.fromFen(fen);
    expect(queen.move({ from: 'a7', to: 'a8', promotion: 'q' }).uci).toBe('a7a8q');
  });

  it('legalMoves lista las 20 jugadas iniciales', () => {
    expect(new Game().legalMoves()).toHaveLength(20);
  });
});

describe('tablas por reclamo y automáticas', () => {
  it('triple repetición: se puede reclamar y termina en tablas', () => {
    const game = Game.fromMoves(cycles(2));
    expect(game.claimableDraw()).toBe('threefold_repetition');
    expect(game.result).toBeNull();
    game.claimDraw('black');
    expect(game.result).toEqual({ winner: null, reason: 'threefold_repetition' });
  });

  it('reclamar antes de tiempo tira cannot_claim_draw', () => {
    const game = Game.fromMoves(cycles(1));
    expect(game.claimableDraw()).toBeNull();
    expect(codeOf(() => game.claimDraw('white'))).toBe('cannot_claim_draw');
    expect(game.result).toBeNull();
  });

  it('la casilla al paso no rompe el conteo de repeticiones', () => {
    const game = Game.fromMoves(['e4', 'Nf6', 'Nf3', 'Ng8', 'Ng1']);
    expect(game.claimableDraw()).toBeNull();
    game.move('Nf6');
    game.move('Nf3');
    game.move('Ng8');
    game.move('Ng1');
    expect(game.claimableDraw()).toBe('threefold_repetition');
  });

  it('quíntuple repetición: tablas automáticas', () => {
    const game = Game.fromMoves(cycles(4));
    expect(game.result).toEqual({ winner: null, reason: 'fivefold_repetition' });
  });

  it('50 jugadas: reclamable al llegar a 100 medias jugadas', () => {
    const game = Game.fromFen('4k3/8/8/8/8/8/4R3/4K3 w - - 98 80');
    game.move('Ra2');
    expect(game.claimableDraw()).toBeNull();
    game.move('Kd7');
    expect(game.claimableDraw()).toBe('fifty_moves');
    game.claimDraw('white');
    expect(game.result).toEqual({ winner: null, reason: 'fifty_moves' });
  });

  it('75 jugadas: tablas automáticas', () => {
    const game = Game.fromFen('4k3/8/8/8/8/8/4R3/4K3 w - - 149 80');
    game.move('Ra2');
    expect(game.result).toEqual({ winner: null, reason: 'seventy_five_moves' });
  });

  it('el jaque mate tiene prioridad sobre las 75 jugadas', () => {
    const game = Game.fromFen('6k1/5ppp/8/8/8/8/8/R3K3 w - - 149 90');
    game.move('Ra8#');
    expect(game.result).toEqual({ winner: 'white', reason: 'checkmate' });
  });
});

describe('ofertas de tablas', () => {
  it('la oferta se hace con la jugada y el rival la acepta', () => {
    const game = new Game();
    game.move('e4', { offerDraw: true });
    expect(game.drawOffer).toBe('white');
    game.acceptDraw('black');
    expect(game.result).toEqual({ winner: null, reason: 'agreement' });
    expect(game.drawOffer).toBeNull();
  });

  it('el rival la rechaza y se borra', () => {
    const game = new Game();
    game.move('e4', { offerDraw: true });
    game.declineDraw('black');
    expect(game.drawOffer).toBeNull();
    expect(game.result).toBeNull();
  });

  it('vence si el rival mueve', () => {
    const game = new Game();
    game.move('e4', { offerDraw: true });
    game.move('e5');
    expect(game.drawOffer).toBeNull();
    expect(codeOf(() => game.acceptDraw('black'))).toBe('no_draw_offer');
  });

  it('quien ofreció no puede aceptar ni rechazar la propia', () => {
    const game = new Game();
    game.move('e4', { offerDraw: true });
    expect(codeOf(() => game.acceptDraw('white'))).toBe('own_draw_offer');
    expect(codeOf(() => game.declineDraw('white'))).toBe('own_draw_offer');
    expect(game.drawOffer).toBe('white');
  });

  it('aceptar sin oferta tira no_draw_offer', () => {
    const game = new Game();
    expect(codeOf(() => game.acceptDraw('black'))).toBe('no_draw_offer');
  });
});

describe('abandono y caída de bandera', () => {
  it('abandonar da la victoria al rival', () => {
    const game = new Game();
    game.resign('white');
    expect(game.result).toEqual({ winner: 'black', reason: 'resignation' });
  });

  it('bandera con rival con material: gana el rival', () => {
    const game = Game.fromMoves(['e4', 'e5']);
    game.flagFall('black');
    expect(game.result).toEqual({ winner: 'white', reason: 'timeout' });
  });

  it('bandera con rival solo con rey: tablas', () => {
    const game = Game.fromFen('4k3/8/8/8/8/8/8/4K2R w - - 0 1');
    game.flagFall('white');
    expect(game.result).toEqual({ winner: null, reason: 'timeout_vs_insufficient_material' });
  });

  it('bandera con rival con rey y caballo: tablas', () => {
    const game = Game.fromFen('4k3/8/8/8/8/8/8/3NK2R w - - 0 1');
    game.flagFall('black');
    expect(game.result?.winner).toBe('white');
    const other = Game.fromFen('4k2n/8/8/8/8/8/8/4K2R w - - 0 1');
    other.flagFall('white');
    expect(other.result).toEqual({ winner: null, reason: 'timeout_vs_insufficient_material' });
  });
});
