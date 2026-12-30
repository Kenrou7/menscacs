import type { LiveGameView, LiveMove } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { clocksAt } from './clocks';

const move = (clockMs: number): LiveMove => ({ san: 'a', uci: 'a1a2', offeredDraw: false, clockMs, spentMs: 1000 });

function view(overrides: Partial<LiveGameView> = {}): LiveGameView {
  return {
    id: 'g',
    status: 'finished',
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
    category: 'blitz',
    handicap: null,
    players: { white: null, black: null },
    invitee: null,
    listed: false,
    startingMs: { white: 60_000, black: 300_000 },
    moves: [move(58_000), move(295_000), move(55_000)],
    fen: '',
    turn: 'black',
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

describe('clocksAt', () => {
  it('en la posición inicial son los tiempos con los que empezó cada uno', () => {
    expect(clocksAt(view(), 0)).toEqual({ white: 60_000, black: 300_000 });
  });

  it('después de cada jugada, el reloj que dejó la última de cada color', () => {
    expect(clocksAt(view(), 1)).toEqual({ white: 58_000, black: 300_000 });
    expect(clocksAt(view(), 2)).toEqual({ white: 58_000, black: 295_000 });
    expect(clocksAt(view(), 3)).toEqual({ white: 55_000, black: 295_000 });
  });

  it('un índice fuera de rango se acota', () => {
    expect(clocksAt(view(), 99)).toEqual({ white: 55_000, black: 295_000 });
    expect(clocksAt(view(), -4)).toEqual({ white: 60_000, black: 300_000 });
  });

  it('por correspondencia no hay relojes que mostrar', () => {
    const timeControl = { kind: 'correspondence', daysPerMove: 3 } as const;
    expect(clocksAt(view({ timeControl }), 0)).toBeNull();
    expect(clocksAt(view({ timeControl }), 2)).toBeNull();
  });

  it('sin tiempos de inicio usa la base del ritmo', () => {
    expect(clocksAt(view({ startingMs: null }), 0)).toEqual({ white: 300_000, black: 300_000 });
  });
});
