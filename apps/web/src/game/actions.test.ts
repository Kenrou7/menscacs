import type { LiveGameView } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { canAnalyze, canRematch, colorOf, controlsFor, isOngoingCorrespondence, rematchPath } from './actions';

function view(overrides: Partial<LiveGameView> = {}): LiveGameView {
  return {
    id: 'g',
    status: 'started',
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
    category: 'blitz',
    handicap: null,
    players: { white: { username: 'Ana', elo: 1200 }, black: { username: 'Beto', elo: 1200 } },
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

describe('colorOf', () => {
  it('reconoce el color sin distinguir mayúsculas', () => {
    expect(colorOf(view(), 'ana')).toBe('white');
    expect(colorOf(view(), 'BETO')).toBe('black');
  });
  it('espectador o sin cuenta no tiene color', () => {
    expect(colorOf(view(), 'Carla')).toBeNull();
    expect(colorOf(view(), null)).toBeNull();
    expect(colorOf(view({ players: { white: null, black: null } }), 'Ana')).toBeNull();
  });
});

describe('controlsFor', () => {
  it('quien mira no puede hacer nada', () => {
    expect(controlsFor(view(), null, false)).toEqual({
      canMove: false,
      canResign: false,
      canOfferWithMove: false,
      incomingDraw: false,
      outgoingDraw: false,
      claim: null,
    });
  });
  it('mueve solo quien tiene el turno', () => {
    expect(controlsFor(view(), 'white', false).canMove).toBe(true);
    expect(controlsFor(view(), 'black', false).canMove).toBe(false);
    expect(controlsFor(view(), 'black', false).canResign).toBe(true);
  });
  it('repasando no se mueve pero se sigue pudiendo abandonar', () => {
    const controls = controlsFor(view(), 'white', true);
    expect(controls.canMove).toBe(false);
    expect(controls.canOfferWithMove).toBe(false);
    expect(controls.canResign).toBe(true);
  });
  it('no hay acciones antes de empezar ni después de terminar', () => {
    expect(controlsFor(view({ status: 'waiting' }), 'white', false).canMove).toBe(false);
    expect(controlsFor(view({ status: 'finished' }), 'white', false).canResign).toBe(false);
    expect(controlsFor(view({ status: 'aborted' }), 'white', false).canMove).toBe(false);
  });
  it('distingue la oferta del rival de la propia', () => {
    const offered = view({ drawOffer: 'black' });
    expect(controlsFor(offered, 'white', false).incomingDraw).toBe(true);
    expect(controlsFor(offered, 'white', false).outgoingDraw).toBe(false);
    expect(controlsFor(offered, 'black', false).incomingDraw).toBe(false);
    expect(controlsFor(offered, 'black', false).outgoingDraw).toBe(true);
  });
  it('se puede reclamar cuando la condición se cumple', () => {
    expect(controlsFor(view({ claimableDraw: 'fifty_moves' }), 'black', false).claim).toBe('fifty_moves');
    expect(controlsFor(view({ claimableDraw: 'fifty_moves' }), null, false).claim).toBeNull();
  });
  it('el espectador no tiene ninguna acción', () => {
    const controls = controlsFor(view({ drawOffer: 'black' }), null, false);
    expect(controls).toMatchObject({ canMove: false, canResign: false, canOfferWithMove: false, incomingDraw: false });
  });
});

describe('revancha', () => {
  it('se ofrece solo a quien jugó y con la partida terminada o anulada', () => {
    for (const status of ['finished', 'aborted'] as const) {
      expect(canRematch(view({ status }), 'white')).toBe(true);
      expect(canRematch(view({ status }), null)).toBe(false);
    }
    for (const status of ['waiting', 'started', 'declined'] as const) {
      expect(canRematch(view({ status }), 'black')).toBe(false);
    }
  });

  it('las partidas de torneo no tienen revancha', () => {
    expect(canRematch(view({ status: 'finished', tournament: { id: 't', round: 2 } }), 'white')).toBe(false);
  });

  it('lleva a esperar o aceptar el desafío, o a jugar si ya empezó', () => {
    expect(rematchPath(view({ id: 'abc', status: 'waiting' }))).toBe('/challenge/abc');
    expect(rematchPath(view({ id: 'abc', status: 'started' }))).toBe('/game/abc');
  });
});

describe('canAnalyze', () => {
  it('con reloj solo se ofrece cuando la partida terminó', () => {
    for (const status of ['waiting', 'started', 'declined', 'aborted'] as const) {
      expect(canAnalyze(view({ status }))).toBe(false);
    }
    expect(canAnalyze(view({ status: 'finished' }))).toBe(true);
  });

  it('por correspondencia también se ofrece mientras se juega, pero no antes de empezar', () => {
    const timeControl = { kind: 'correspondence', daysPerMove: 3 } as const;
    expect(canAnalyze(view({ timeControl, status: 'started' }))).toBe(true);
    expect(isOngoingCorrespondence(view({ timeControl, status: 'started' }))).toBe(true);
    for (const status of ['waiting', 'declined', 'aborted'] as const) {
      expect(canAnalyze(view({ timeControl, status }))).toBe(false);
    }
  });
});
