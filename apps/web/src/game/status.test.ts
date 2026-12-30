import type { LiveGameView, ResultReason } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { es } from '../i18n/es';
import { errorKey, resultKey, statusKey } from './status';

function view(overrides: Partial<LiveGameView> = {}): LiveGameView {
  return {
    id: 'g',
    status: 'started',
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
    category: 'blitz',
    handicap: null,
    players: { white: null, black: null },
    invitee: null,
    listed: false,
    startingMs: null,
    moves: [],
    fen: '',
    turn: 'white',
    isCheck: false,
    clock: null,
    serverNow: 0,
    deadline: null,
    firstMoveDeadline: null,
    drawOffer: null,
    claimableDraw: null,
    result: null,
    endedAt: null,
    tournament: null,
    ...overrides,
  };
}

const REASONS: ResultReason[] = [
  'checkmate',
  'stalemate',
  'insufficient_material',
  'fivefold_repetition',
  'seventy_five_moves',
  'threefold_repetition',
  'fifty_moves',
  'agreement',
  'resignation',
  'timeout',
  'timeout_vs_insufficient_material',
];

describe('resultKey', () => {
  it('es null mientras la partida sigue', () => {
    expect(resultKey(view())).toBeNull();
    expect(resultKey(view({ status: 'waiting' }))).toBeNull();
  });
  it('dice quién ganó y por qué', () => {
    const finished = view({ status: 'finished', result: { winner: 'white', reason: 'checkmate' } });
    expect(es[resultKey(finished)!]).toBe('Ganan las blancas por jaque mate');
    expect(en[resultKey(finished)!]).toBe('White wins by checkmate');
    const resigned = view({ status: 'finished', result: { winner: 'black', reason: 'resignation' } });
    expect(es[resultKey(resigned)!]).toBe('Ganan las negras por abandono');
  });
  it('las tablas y la partida anulada tienen su texto', () => {
    const draw = view({ status: 'finished', result: { winner: null, reason: 'agreement' } });
    expect(es[resultKey(draw)!]).toBe('Tablas por acuerdo');
    expect(es[resultKey(view({ status: 'aborted' }))!]).toBe('Partida anulada: no se hizo la primera jugada');
  });
  it('todos los motivos tienen texto, con o sin ganador', () => {
    for (const reason of REASONS) {
      for (const winner of ['white', 'black', null] as const) {
        const key = resultKey(view({ status: 'finished', result: { winner, reason } }));
        expect(key).not.toBeNull();
        if (reason === 'checkmate' || reason === 'resignation' || reason === 'timeout') {
          if (winner) expect(key).not.toBe('game.result.unknown');
        } else if (!winner) {
          expect(key).not.toBe('game.result.unknown');
        }
      }
    }
  });
});

describe('statusKey', () => {
  it('espera, turno propio y turno del otro', () => {
    expect(statusKey(view({ status: 'waiting' }), null)).toBe('game.status.waiting');
    expect(statusKey(view({ status: 'declined' }), null)).toBe('game.status.declined');
    expect(statusKey(view({ status: 'cancelled' }), null)).toBe('game.status.cancelled');
    expect(statusKey(view(), 'white')).toBe('game.status.yourTurn');
    expect(statusKey(view(), 'black')).toBe('game.status.whiteTurn');
    expect(statusKey(view({ turn: 'black' }), null)).toBe('game.status.blackTurn');
  });
  it('al terminar muestra el resultado', () => {
    const over = view({ status: 'finished', result: { winner: null, reason: 'stalemate' } });
    expect(statusKey(over, 'white')).toBe('game.result.stalemate');
  });
});

describe('errorKey', () => {
  it('traduce los errores de juego y deja uno genérico para el resto', () => {
    expect(errorKey('illegal_move')).toBe('game.error.illegal_move');
    expect(errorKey('not_your_turn')).toBe('game.error.not_your_turn');
    expect(errorKey('game_over')).toBe('game.error.game_over');
    expect(errorKey('invalid_message')).toBe('game.error.generic');
  });
});
