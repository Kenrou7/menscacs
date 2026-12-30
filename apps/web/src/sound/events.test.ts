import type { LiveGameView, LiveMove, LiveStatus } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { crossedLowTime, lowTimeThresholdMs, soundForUpdate } from './events';

const move = (san: string): LiveMove => ({ san, uci: 'e2e4', offeredDraw: false, clockMs: 0, spentMs: 0 });

function view(status: LiveStatus, sans: string[]): LiveGameView {
  return {
    id: 'g',
    status,
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
    category: 'blitz',
    handicap: null,
    players: { white: { username: 'Ana', elo: 1200 }, black: { username: 'Beto', elo: 1200 } },
    invitee: null,
    listed: false,
    startingMs: null,
    moves: sans.map(move),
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
  };
}

describe('soundForUpdate', () => {
  it('sin estado anterior no suena', () => {
    expect(soundForUpdate(null, view('started', ['e4']))).toBeNull();
  });

  it('distingue jugada, captura y jaque por el SAN', () => {
    const before = view('started', ['e4']);
    expect(soundForUpdate(before, view('started', ['e4', 'e5']))).toBe('move');
    expect(soundForUpdate(before, view('started', ['e4', 'Nxe4']))).toBe('capture');
    expect(soundForUpdate(before, view('started', ['e4', 'Bb4+']))).toBe('check');
    expect(soundForUpdate(before, view('started', ['e4', 'Qxf7+']))).toBe('check');
    expect(soundForUpdate(before, view('started', ['e4', 'exd5']))).toBe('capture');
  });

  it('el final tiene prioridad sobre la jugada', () => {
    expect(soundForUpdate(view('started', ['f3']), view('finished', ['f3', 'Qh4#']))).toBe('end');
    expect(soundForUpdate(view('started', []), view('aborted', []))).toBe('end');
    expect(soundForUpdate(view('waiting', []), view('finished', []))).toBe('end');
  });

  it('sin cambios, o con la partida ya terminada, no suena', () => {
    const same = view('started', ['e4']);
    expect(soundForUpdate(same, view('started', ['e4']))).toBeNull();
    expect(soundForUpdate(view('finished', ['e4']), view('finished', ['e4']))).toBeNull();
    expect(soundForUpdate(view('waiting', []), view('started', []))).toBeNull();
  });
});

describe('poco tiempo', () => {
  it('el umbral es el 10% de la base, entre 5 y 20 s', () => {
    expect(lowTimeThresholdMs(60_000)).toBe(6_000);
    expect(lowTimeThresholdMs(30_000)).toBe(5_000);
    expect(lowTimeThresholdMs(300_000)).toBe(20_000);
    expect(lowTimeThresholdMs(3_600_000)).toBe(20_000);
  });

  it('solo avisa al cruzar el umbral hacia abajo', () => {
    expect(crossedLowTime(7_000, 5_900, 6_000)).toBe(true);
    expect(crossedLowTime(7_000, 6_000, 6_000)).toBe(true);
    expect(crossedLowTime(5_000, 4_000, 6_000)).toBe(false);
    expect(crossedLowTime(4_000, 9_000, 6_000)).toBe(false);
    expect(crossedLowTime(null, 1_000, 6_000)).toBe(false);
  });
});
