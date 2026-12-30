import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { deletedUserName } from '../account/username';
import { gamePgn } from './pgn';
import type { LiveGameView, LiveMove } from './types';

const SITE = 'https://menscacs.example/game/g1';
/** 2026-03-07T15:30:00Z */
const ENDED = Date.UTC(2026, 2, 7, 15, 30, 0);

/** Juega las jugadas SAN con chess.js para tener también el UCI; cada una deja 1 s menos de reloj. */
function movesOf(sans: readonly string[], clockStart = 300_000): LiveMove[] {
  const chess = new Chess();
  return sans.map((san, i) => {
    const m = chess.move(san);
    return { san: m.san, uci: m.from + m.to + (m.promotion ?? ''), offeredDraw: false, clockMs: clockStart - i * 1500, spentMs: 1500 };
  });
}

const MATE = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'];

function view(overrides: Partial<LiveGameView> = {}): LiveGameView {
  const moves = overrides.moves ?? movesOf(MATE);
  const chess = new Chess();
  for (const m of moves) chess.move(m.san);
  return {
    id: 'g1',
    status: 'finished',
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
    category: 'blitz',
    handicap: null,
    players: { white: { username: 'ana', elo: 1500 }, black: { username: 'beto', elo: 1200 } },
    invitee: null,
    listed: false,
    startingMs: { white: 300_000, black: 300_000 },
    moves,
    fen: chess.fen(),
    turn: chess.turn() === 'w' ? 'white' : 'black',
    isCheck: chess.inCheck(),
    clock: null,
    serverNow: ENDED,
    deadline: null,
    firstMoveDeadline: null,
    drawOffer: null,
    claimableDraw: null,
    result: { winner: 'white', reason: 'checkmate' },
    endedAt: ENDED,
    tournament: null,
    ...overrides,
  };
}

const headerLines = (pgn: string): string[] => pgn.split('\n\n')[0]?.split('\n') ?? [];

describe('gamePgn', () => {
  it('lleva los encabezados en orden', () => {
    expect(headerLines(gamePgn(view(), { site: SITE }))).toEqual([
      '[Event "Menscacs"]',
      `[Site "${SITE}"]`,
      '[Date "2026.03.07"]',
      '[Round "-"]',
      '[White "ana"]',
      '[Black "beto"]',
      '[Result "1-0"]',
      '[WhiteElo "1500"]',
      '[BlackElo "1200"]',
      '[TimeControl "300+0"]',
      '[Termination "normal"]',
    ]);
  });

  it('expresa el ritmo en segundos con incremento', () => {
    const pgn = gamePgn(view({ timeControl: { kind: 'clock', baseMinutes: 3, incrementSeconds: 2 } }), { site: SITE });
    expect(pgn).toContain('[TimeControl "180+2"]');
  });

  it('por correspondencia el ritmo es "-" y no hay comentarios de reloj', () => {
    const pgn = gamePgn(view({ timeControl: { kind: 'correspondence', daysPerMove: 3 } }), { site: SITE });
    expect(pgn).toContain('[TimeControl "-"]');
    expect(pgn).not.toContain('%clk');
    expect(pgn).toContain('1. e4 1... e5');
  });

  it.each([
    [{ winner: 'white', reason: 'checkmate' } as const, '1-0'],
    [{ winner: 'black', reason: 'resignation' } as const, '0-1'],
    [{ winner: null, reason: 'agreement' } as const, '1/2-1/2'],
  ])('resultado %o es %s', (result, expected) => {
    const pgn = gamePgn(view({ result }), { site: SITE });
    expect(pgn).toContain(`[Result "${expected}"]`);
    expect(pgn.trimEnd().endsWith(expected)).toBe(true);
  });

  it('una partida sin terminar es "*" y la fecha queda indeterminada', () => {
    const pgn = gamePgn(view({ status: 'started', result: null, endedAt: null }), { site: SITE });
    expect(pgn).toContain('[Result "*"]');
    expect(pgn).toContain('[Date "????.??.??"]');
    expect(pgn.trimEnd().endsWith('*')).toBe(true);
  });

  it('marca la terminación por tiempo y la partida anulada', () => {
    const timeout = gamePgn(view({ result: { winner: 'black', reason: 'timeout' } }), { site: SITE });
    expect(timeout).toContain('[Termination "time forfeit"]');
    const aborted = gamePgn(view({ status: 'aborted', result: null, moves: [] }), { site: SITE });
    expect(aborted).toContain('[Termination "abandoned"]');
    expect(aborted).toContain('[Result "*"]');
  });

  it('una cuenta eliminada figura como "?"', () => {
    const pgn = gamePgn(
      view({
        players: {
          white: { username: deletedUserName(), elo: 1200 },
          black: { username: 'ana', elo: 1300 },
        },
      }),
      { site: SITE },
    );
    expect(pgn).toContain('[White "?"]');
    expect(pgn).toContain('[Black "ana"]');
    expect(pgn).not.toContain('~');
  });

  it('escapa barras y comillas en los valores', () => {
    const pgn = gamePgn(view({ players: { white: { username: 'a"b\\c', elo: 1200 }, black: null } }), { site: SITE });
    expect(pgn).toContain('[White "a\\"b\\\\c"]');
    expect(pgn).toContain('[Black "?"]');
    expect(pgn).not.toContain('BlackElo');
  });

  it('agrega el reloj de cada jugada, truncado a segundos', () => {
    const moves = movesOf(['e4', 'e5'], 3_725_999);
    const pgn = gamePgn(view({ moves, result: null, status: 'started' }), { site: SITE });
    expect(pgn).toContain('1. e4 {[%clk 1:02:05]} 1... e5 {[%clk 1:02:04]}');
  });

  it('corta las líneas en 80 caracteres sin partir jugadas', () => {
    const pgn = gamePgn(view(), { site: SITE });
    const lines = (pgn.split('\n\n')[1] ?? '').trimEnd().split('\n');
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(80);
      // Ninguna línea empieza con un comentario ni termina con un número suelto.
      expect(line).not.toMatch(/^\{/);
      expect(line).not.toMatch(/\d+\.{1,3}$/);
    }
  });

  it('una partida sin jugadas lleva solo el resultado', () => {
    const pgn = gamePgn(view({ moves: [], result: { winner: null, reason: 'agreement' } }), { site: SITE });
    expect(pgn.split('\n\n')[1]).toBe('1/2-1/2\n');
  });

  it('chess.js lo vuelve a leer y llega a la misma posición', () => {
    const original = view();
    const reread = new Chess();
    reread.loadPgn(gamePgn(original, { site: SITE }));
    expect(reread.fen()).toBe(original.fen);
    expect(reread.history()).toEqual(MATE);
    expect(reread.getHeaders()['White']).toBe('ana');
  });

  it('un PGN con coronación y enroque también se relee', () => {
    const sans = ['e4', 'd5', 'exd5', 'c6', 'dxc6', 'Nf6', 'cxb7', 'Nbd7', 'bxa8=Q', 'e6', 'Nf3', 'Bd6', 'Be2', 'O-O', 'O-O'];
    const original = view({ moves: movesOf(sans), result: null, status: 'started', endedAt: null });
    const reread = new Chess();
    reread.loadPgn(gamePgn(original, { site: SITE }));
    expect(reread.fen()).toBe(original.fen);
  });
});
