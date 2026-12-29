import type { TournamentLiveView } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { canWithdraw, countdownMs, formatCountdown, formatPoints, gameToFollow, newerSnapshot, resultLabel } from './liveDisplay';

function live(patch: Partial<TournamentLiveView> = {}): TournamentLiveView {
  return {
    phase: 'playing',
    round: 1,
    totalRounds: 3,
    nextRoundAt: null,
    finishedAt: null,
    serverNow: 1000,
    rounds: [],
    standings: [],
    crosstable: null,
    corrections: [],
    viewer: { currentGameId: null, withdrawn: false },
    ...patch,
  };
}

describe('resultLabel', () => {
  it('usa la notación desde el lado de las blancas y nada mientras se juega', () => {
    expect(resultLabel('white')).toBe('1-0');
    expect(resultLabel('black')).toBe('0-1');
    expect(resultLabel('draw')).toBe('½-½');
    expect(resultLabel(null)).toBeNull();
  });
});

describe('formatPoints', () => {
  it('escribe los medios', () => {
    expect([0, 0.5, 1, 1.5, 3].map(formatPoints)).toEqual(['0', '½', '1', '1½', '3']);
  });
});

describe('cuenta regresiva', () => {
  it('descuenta contra la hora del servidor estimada', () => {
    const view = live({ phase: 'break', nextRoundAt: 70_000 });
    expect(countdownMs(view, 1_000, 9_000)).toBe(60_000);
    expect(countdownMs(view, 100_000, 0)).toBe(0);
    expect(countdownMs(live(), 5, 0)).toBe(0);
  });

  it('formatea m:ss redondeando hacia arriba', () => {
    expect(formatCountdown(60_000)).toBe('1:00');
    expect(formatCountdown(59_001)).toBe('1:00');
    expect(formatCountdown(5_000)).toBe('0:05');
    expect(formatCountdown(1)).toBe('0:01');
    expect(formatCountdown(0)).toBe('0:00');
    expect(formatCountdown(-5)).toBe('0:00');
  });
});

describe('gameToFollow', () => {
  it('lleva a la partida nueva y no a la que ya se conocía', () => {
    expect(gameToFollow('g2', 'g1')).toBe('/game/g2');
    expect(gameToFollow('g2', null)).toBe('/game/g2');
    expect(gameToFollow('g1', 'g1')).toBeNull();
    expect(gameToFollow(null, 'g1')).toBeNull();
  });
});

describe('canWithdraw', () => {
  it('solo inscriptos, una vez y con el torneo en marcha', () => {
    expect(canWithdraw(true, live())).toBe(true);
    expect(canWithdraw(false, live())).toBe(false);
    expect(canWithdraw(true, live({ viewer: { currentGameId: null, withdrawn: true } }))).toBe(false);
    expect(canWithdraw(true, live({ phase: 'finished' }))).toBe(false);
  });
});

describe('newerSnapshot', () => {
  it('se queda con la de hora de servidor más nueva', () => {
    const old = { live: live({ serverNow: 1 }) };
    const fresh = { live: live({ serverNow: 2 }) };
    expect(newerSnapshot(old, fresh)).toBe(fresh);
    expect(newerSnapshot(fresh, old)).toBe(fresh);
    expect(newerSnapshot(null, old)).toBe(old);
    expect(newerSnapshot<typeof old>(null, null)).toBeNull();
  });
});
