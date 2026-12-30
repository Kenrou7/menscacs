import type { LiveGameView } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { clockOffset, firstMoveRemainingMs, formatClock, formatSpent, isLowTime, remainingMs } from './clockDisplay';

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
    clock: { whiteMs: 120_000, blackMs: 90_000, running: 'white' },
    serverNow: 10_000,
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

describe('formatClock', () => {
  it('muestra m:ss desde 10 s', () => {
    expect(formatClock(300_000)).toBe('5:00');
    expect(formatClock(60_000)).toBe('1:00');
    expect(formatClock(59_999)).toBe('0:59');
    expect(formatClock(10_000)).toBe('0:10');
    expect(formatClock(10_999)).toBe('0:10');
  });
  it('muestra décimas con menos de 10 s, truncando', () => {
    expect(formatClock(9_999)).toBe('9.9');
    expect(formatClock(9_400)).toBe('9.4');
    expect(formatClock(100)).toBe('0.1');
    expect(formatClock(99)).toBe('0.0');
    expect(formatClock(0)).toBe('0.0');
  });
  it('nunca es negativo', () => {
    expect(formatClock(-500)).toBe('0.0');
  });
  it('isLowTime marca el umbral de 10 s', () => {
    expect(isLowTime(9_999)).toBe(true);
    expect(isLowTime(10_000)).toBe(false);
  });
});

describe('formatSpent', () => {
  it.each([
    [0, '0.0 s'],
    [3250, '3.2 s'],
    [9999, '9.9 s'],
    [10_000, '10 s'],
    [12_900, '12 s'],
    [59_999, '59 s'],
    [60_000, '1:00'],
    [125_400, '2:05'],
    [3_599_999, '59:59'],
    [3_600_000, '1 h 0 min'],
    [90_000_000, '1 d 1 h'],
    [-5, '0.0 s'],
  ])('%d ms es %s', (ms, expected) => {
    expect(formatSpent(ms)).toBe(expected);
  });
});

describe('remainingMs', () => {
  const v = view();
  // El reloj local va 5 s atrás del servidor: serverNow = 10_000 cuando local = 5_000.
  const offset = clockOffset(10_000, 5_000);

  it('al recibir el estado no descuenta nada', () => {
    expect(remainingMs(v, 'white', 5_000, offset)).toBe(120_000);
  });
  it('resta solo al reloj que corre, según la hora estimada del servidor', () => {
    expect(remainingMs(v, 'white', 7_500, offset)).toBe(117_500);
    expect(remainingMs(v, 'black', 7_500, offset)).toBe(90_000);
  });
  it('no baja de 0', () => {
    expect(remainingMs(v, 'white', 500_000, offset)).toBe(0);
  });
  it('no suma si el reloj local retrocede', () => {
    expect(remainingMs(v, 'white', 4_000, offset)).toBe(120_000);
  });
  it('con el reloj detenido muestra lo guardado', () => {
    const stopped = view({ clock: { whiteMs: 1_000, blackMs: 2_000, running: null } });
    expect(remainingMs(stopped, 'black', 99_999, offset)).toBe(2_000);
  });
  it('sin reloj usa el tiempo inicial de cada color o la base', () => {
    expect(remainingMs(view({ clock: null }), 'white', 0, 0)).toBe(300_000);
    expect(remainingMs(view({ clock: null, startingMs: { white: 60_000, black: 300_000 } }), 'white', 0, 0)).toBe(60_000);
  });
});

describe('firstMoveRemainingMs', () => {
  it('cuenta hacia el plazo con la hora estimada del servidor', () => {
    const v = view({ firstMoveDeadline: 40_000 });
    expect(firstMoveRemainingMs(v, 5_000, 5_000)).toBe(30_000);
    expect(firstMoveRemainingMs(v, 50_000, 5_000)).toBe(0);
  });
  it('es null sin plazo o fuera de una partida en curso', () => {
    expect(firstMoveRemainingMs(view(), 0, 0)).toBeNull();
    expect(firstMoveRemainingMs(view({ status: 'waiting', firstMoveDeadline: 5 }), 0, 0)).toBeNull();
  });
});
