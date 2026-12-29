import type { HandicapConfig, LiveGameView } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { creatorOf, inviteRole, summarizeInvite } from './summary';

describe('inviteRole', () => {
  const challenge = { invitee: 'Beto' } as LiveGameView;

  it('una invitación abierta es de cualquiera', () => {
    expect(inviteRole({ invitee: null } as LiveGameView, 'ana')).toBe('open');
  });

  it('un desafío es para el nombrado, sin distinguir mayúsculas', () => {
    expect(inviteRole(challenge, 'beto')).toBe('invitee');
    expect(inviteRole(challenge, 'ana')).toBe('other');
    expect(inviteRole(challenge, null)).toBe('other');
  });
});

function waiting(options: {
  creatorColor?: 'white' | 'black';
  elo?: number;
  base?: number;
  increment?: number;
  handicap?: HandicapConfig | null;
} = {}): LiveGameView {
  const { creatorColor = 'white', elo = 2000, base = 5, increment = 3, handicap = null } = options;
  const creator = { username: 'ana', elo };
  return {
    id: 'abc',
    status: 'waiting',
    timeControl: { kind: 'clock', baseMinutes: base, incrementSeconds: increment },
    category: 'blitz',
    handicap,
    players: { white: creatorColor === 'white' ? creator : null, black: creatorColor === 'black' ? creator : null },
  } as LiveGameView;
}

const HANDICAP: HandicapConfig = { percentPerStep: 20, eloPerStep: 200 };

describe('summarizeInvite', () => {
  it('muestra ritmo, categoría, creador y el color opuesto para quien acepta', () => {
    const summary = summarizeInvite(waiting({ creatorColor: 'black' }), 1500);
    expect(summary).toMatchObject({
      timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 3 },
      category: 'blitz',
      creator: { username: 'ana', elo: 2000, color: 'black' },
      guestColor: 'white',
      handicap: null,
    });
  });

  it('sin handicap los dos juegan con la base completa', () => {
    expect(summarizeInvite(waiting(), 1500)?.times).toEqual({ creator: 300_000, guest: 300_000 });
  });

  it('con handicap le saca tiempo al de más Elo: creador con blancas', () => {
    // 2000 contra 1800: un escalón, 20%.
    expect(summarizeInvite(waiting({ handicap: HANDICAP }), 1800)?.times).toEqual({ creator: 240_000, guest: 300_000 });
  });

  it('con handicap le saca tiempo al de más Elo: creador con negras e invitado de más Elo', () => {
    const summary = summarizeInvite(waiting({ creatorColor: 'black', elo: 1200, handicap: HANDICAP }), 2000);
    expect(summary?.times).toEqual({ creator: 300_000, guest: 60_000 });
  });

  it('respeta el tope de 80%', () => {
    expect(summarizeInvite(waiting({ elo: 3000, handicap: HANDICAP }), 1200)?.times?.creator).toBe(60_000);
  });

  it('sin Elo del invitado asume 1200', () => {
    expect(summarizeInvite(waiting({ handicap: HANDICAP }))?.times).toEqual({ creator: 60_000, guest: 300_000 });
  });

  it('por correspondencia no hay tiempo de cada uno: solo los días por jugada', () => {
    const view = { ...waiting(), timeControl: { kind: 'correspondence', daysPerMove: 3 }, category: 'correspondence' } as LiveGameView;
    const summary = summarizeInvite(view, 1500);
    expect(summary).toMatchObject({ timeControl: { kind: 'correspondence', daysPerMove: 3 }, times: null, handicap: null });
  });

  it('una partida sin jugadores no tiene resumen', () => {
    const empty = { ...waiting(), players: { white: null, black: null } };
    expect(creatorOf(empty)).toBeNull();
    expect(summarizeInvite(empty)).toBeNull();
  });
});
