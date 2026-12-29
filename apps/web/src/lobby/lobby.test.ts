import type { PublicLobbyEntry } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { canAccept, guestColorOf, newestFirst } from './entries';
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

describe('parseLobbyMessage', () => {
  it('lee un mensaje completo', () => {
    const message = { type: 'lobby', open: [entry('a')], incoming: [], outgoing: [entry('b', { invitee: 'beto' })] };
    expect(parseLobbyMessage(JSON.stringify(message))).toEqual(message);
  });

  it('descarta lo que no entiende', () => {
    expect(parseLobbyMessage('no es json')).toBeNull();
    expect(parseLobbyMessage('null')).toBeNull();
    expect(parseLobbyMessage(JSON.stringify({ type: 'state' }))).toBeNull();
    expect(parseLobbyMessage(JSON.stringify({ type: 'lobby', open: [], incoming: [] }))).toBeNull();
    expect(parseLobbyMessage(JSON.stringify({ type: 'lobby', open: [{ gameId: 1 }], incoming: [], outgoing: [] }))).toBeNull();
  });
});

describe('entradas', () => {
  it('ordena de la más nueva a la más vieja sin tocar la lista original', () => {
    const list = [entry('a', { createdAt: 1 }), entry('b', { createdAt: 3 }), entry('c', { createdAt: 2 })];
    expect(newestFirst(list).map((e) => e.gameId)).toEqual(['b', 'c', 'a']);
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
