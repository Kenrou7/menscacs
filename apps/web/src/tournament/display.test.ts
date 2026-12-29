import type { TournamentView } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { availableActions, swissAdvice, tournamentLink, tournamentPath } from './display';

function tournament(patch: Partial<TournamentView> = {}, viewer: Partial<TournamentView['viewer']> = {}): TournamentView {
  return {
    id: 'abc12345',
    name: 'Copa',
    system: 'swiss',
    rounds: 3,
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
    category: 'blitz',
    breakMinutes: 1,
    handicap: null,
    status: 'registration',
    organizer: { username: 'org' },
    players: [],
    createdAt: 1,
    startedAt: null,
    viewer: { isOrganizer: false, joined: false, ...viewer },
    live: null,
    ...patch,
  };
}

const two = [
  { username: 'a', elo: 1200 },
  { username: 'b', elo: 1200 },
];

describe('availableActions', () => {
  it('quien mira sin cuenta o sin nombre solo ve el aviso para ingresar', () => {
    for (const viewer of ['guest', 'unnamed'] as const) {
      const actions = availableActions(tournament(), viewer);
      expect(actions).toMatchObject({ needsAccount: true, canJoin: false, canLeave: false, canStart: false });
    }
  });

  it('un jugador con nombre se inscribe, y una vez inscripto puede darse de baja', () => {
    expect(availableActions(tournament(), 'member')).toMatchObject({ canJoin: true, canLeave: false, needsAccount: false });
    expect(availableActions(tournament({}, { joined: true }), 'member')).toMatchObject({ canJoin: false, canLeave: true });
  });

  it('con la inscripción cerrada avisa a quien no está inscripto y deja salir a quien sí', () => {
    expect(availableActions(tournament({ status: 'closed' }), 'member')).toMatchObject({
      canJoin: false,
      registrationClosed: true,
    });
    expect(availableActions(tournament({ status: 'closed' }, { joined: true }), 'member')).toMatchObject({
      canLeave: true,
      registrationClosed: false,
    });
  });

  it('el organizador cierra, reabre, saca jugadores, ajusta rondas y empieza', () => {
    const open = availableActions(tournament({ players: two }, { isOrganizer: true }), 'member');
    expect(open).toMatchObject({
      canClose: true,
      canOpen: false,
      canRemove: true,
      canEditRounds: true,
      canStart: true,
      startBlocked: false,
    });
    const closed = availableActions(tournament({ status: 'closed', players: two }, { isOrganizer: true }), 'member');
    expect(closed).toMatchObject({ canClose: false, canOpen: true, canStart: true });
  });

  it('no se puede empezar con menos de 2 inscriptos', () => {
    const one = availableActions(tournament({ players: two.slice(0, 1) }, { isOrganizer: true }), 'member');
    expect(one).toMatchObject({ canStart: true, startBlocked: true });
  });

  it('las rondas solo se ajustan en suizo', () => {
    const robin = tournament({ system: 'round-robin', rounds: 1 }, { isOrganizer: true });
    expect(availableActions(robin, 'member').canEditRounds).toBe(false);
  });

  it('un no-organizador no ve ningún control del organizador', () => {
    const actions = availableActions(tournament({ players: two }), 'member');
    expect(actions).toMatchObject({
      canClose: false,
      canOpen: false,
      canRemove: false,
      canEditRounds: false,
      canStart: false,
      startBlocked: false,
    });
  });

  it('un organizador sin sesión activa tampoco ve controles', () => {
    expect(availableActions(tournament({}, { isOrganizer: true }), 'guest').canStart).toBe(false);
  });

  it.each(['started', 'finished'] as const)('con el torneo %s ya no queda ninguna acción', (status) => {
    const started = availableActions(tournament({ status, players: two }, { isOrganizer: true, joined: true }), 'member');
    expect(started).toEqual({
      needsAccount: false,
      canJoin: false,
      canLeave: false,
      registrationClosed: false,
      canClose: false,
      canOpen: false,
      canRemove: false,
      canEditRounds: false,
      canStart: false,
      startBlocked: false,
    });
  });
});

describe('swissAdvice', () => {
  it('da la sugerencia y el máximo para los inscriptos actuales', () => {
    expect(swissAdvice(8)).toEqual({ suggested: 3, max: 7 });
    expect(swissAdvice(5)).toEqual({ suggested: 3, max: 5 });
    expect(swissAdvice(0)).toEqual({ suggested: 1, max: 1 });
  });
});

describe('links', () => {
  it('arma el link y la ruta del torneo', () => {
    expect(tournamentLink('https://x.test', 'abc_12-3')).toBe('https://x.test/tournaments/abc_12-3');
    expect(tournamentPath('abc')).toBe('/tournaments/abc');
  });
});
