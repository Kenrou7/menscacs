import type { LiveEntry, PublicLobbyEntry } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { canAccept, guestColorOf, newestFirst, ownWaitingLive, recentLiveFirst } from './entries';
import { parseLobbyMessage } from './messages';

function entry(gameId: string, patch: Partial<PublicLobbyEntry> = {}): PublicLobbyEntry {
  return {
    gameId,
    creator: { username: 'ana', elo: 1200 },
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
    category: 'blitz',
    handicap: null,
    creatorColor: 'white',
    invitee: null,
    createdAt: 1,
    mine: false,
    ...patch,
  };
}

function liveEntry(gameId: string, patch: Partial<LiveEntry> = {}): LiveEntry {
  return {
    gameId,
    white: { username: 'ana', elo: 1500 },
    black: { username: 'beto', elo: 1300 },
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
    category: 'blitz',
    handicap: null,
    startedAt: 1,
    ...patch,
  };
}

describe('ownWaitingLive', () => {
  const days: Partial<PublicLobbyEntry> = { timeControl: { kind: 'correspondence', daysPerMove: 3 }, category: 'correspondence' };

  it('encuentra la abierta propia o el desafío hecho, con reloj', () => {
    expect(ownWaitingLive({ open: [entry('a'), entry('b', { mine: true })], outgoing: [] })?.gameId).toBe('b');
    expect(ownWaitingLive({ open: [], outgoing: [entry('c', { invitee: 'beto' })] })?.gameId).toBe('c');
  });

  it('ignora las ajenas y las de correspondencia', () => {
    expect(ownWaitingLive({ open: [entry('a')], outgoing: [] })).toBeNull();
    expect(ownWaitingLive({ open: [entry('a', { ...days, mine: true })], outgoing: [entry('b', { ...days, invitee: 'beto' })] })).toBeNull();
  });
});

describe('parseLobbyMessage', () => {
  it('lee un mensaje completo', () => {
    const message = {
      type: 'lobby',
      open: [entry('a')],
      incoming: [],
      outgoing: [entry('b', { invitee: 'beto' })],
      live: [liveEntry('c')],
      correspondence: [{ gameId: 'd', opponent: 'caro', color: 'white', myTurn: true, deadline: 5000 }],
    };
    expect(parseLobbyMessage(JSON.stringify(message))).toEqual(message);
  });

  it('exige `correspondence` válido', () => {
    const base = { type: 'lobby', open: [], incoming: [], outgoing: [], live: [] };
    expect(parseLobbyMessage(JSON.stringify(base))).toBeNull();
    expect(parseLobbyMessage(JSON.stringify({ ...base, correspondence: 'x' }))).toBeNull();
    const game = { gameId: 'd', opponent: 'caro', color: 'white', myTurn: true, deadline: 5000 };
    expect(parseLobbyMessage(JSON.stringify({ ...base, correspondence: [game] }))).not.toBeNull();
    for (const bad of [{ ...game, color: 'rojo' }, { ...game, myTurn: 'si' }, { ...game, deadline: 'hoy' }, { ...game, opponent: 3 }]) {
      expect(parseLobbyMessage(JSON.stringify({ ...base, correspondence: [bad] }))).toBeNull();
    }
  });

  it('exige `live` válido', () => {
    const base = { type: 'lobby', open: [], incoming: [], outgoing: [], correspondence: [] };
    expect(parseLobbyMessage(JSON.stringify(base))).toBeNull();
    expect(parseLobbyMessage(JSON.stringify({ ...base, live: 'x' }))).toBeNull();
    expect(parseLobbyMessage(JSON.stringify({ ...base, live: [{ ...liveEntry('c'), white: null }] }))).toBeNull();
    expect(parseLobbyMessage(JSON.stringify({ ...base, live: [{ ...liveEntry('c'), startedAt: 'ayer' }] }))).toBeNull();
  });

  it('descarta lo que no entiende', () => {
    expect(parseLobbyMessage('no es json')).toBeNull();
    expect(parseLobbyMessage('null')).toBeNull();
    expect(parseLobbyMessage(JSON.stringify({ type: 'state' }))).toBeNull();
    expect(parseLobbyMessage(JSON.stringify({ type: 'lobby', open: [], incoming: [], live: [], correspondence: [] }))).toBeNull();
    expect(
      parseLobbyMessage(
        JSON.stringify({ type: 'lobby', open: [{ gameId: 1 }], incoming: [], outgoing: [], live: [], correspondence: [] }),
      ),
    ).toBeNull();
  });
});

describe('entradas', () => {
  it('ordena de la más nueva a la más vieja sin tocar la lista original', () => {
    const list = [entry('a', { createdAt: 1 }), entry('b', { createdAt: 3 }), entry('c', { createdAt: 2 })];
    expect(newestFirst(list).map((e) => e.gameId)).toEqual(['b', 'c', 'a']);
    expect(list.map((e) => e.gameId)).toEqual(['a', 'b', 'c']);
  });

  it('las partidas en curso van de la más reciente a la más vieja', () => {
    const list = [liveEntry('a', { startedAt: 1 }), liveEntry('b', { startedAt: 3 }), liveEntry('c', { startedAt: 2 })];
    expect(recentLiveFirst(list).map((e) => e.gameId)).toEqual(['b', 'c', 'a']);
    expect(list.map((e) => e.gameId)).toEqual(['a', 'b', 'c']);
  });

  it('quien acepta juega con el color opuesto', () => {
    expect(guestColorOf(entry('a', { creatorColor: 'white' }))).toBe('black');
    expect(guestColorOf(entry('a', { creatorColor: 'black' }))).toBe('white');
  });

  it('no se puede aceptar la propia', () => {
    expect(canAccept(entry('a', { mine: true }))).toBe(false);
    expect(canAccept(entry('a'))).toBe(true);
  });
});
