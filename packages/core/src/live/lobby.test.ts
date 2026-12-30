import { describe, expect, it } from 'vitest';
import { MS_PER_DAY } from '../clock/correspondence';
import { createLiveGame, joinLiveGame } from './live-game';
import type { LiveGameState } from './types';
import {
  addEntry,
  CORRESPONDENCE_ENTRY_MAX_AGE_MS,
  correspondenceEntryOf,
  dropStale,
  emptyLobby,
  endGame,
  LIVE_MAX_AGE_MS,
  normalizeLobby,
  setCorrespondence,
  type CorrespondenceEntry,
  startGame,
  type LiveEntry,
  lobbyViewFor,
  nextWithdrawal,
  removeEntry,
  syncPresence,
  waitingLiveEntryOf,
  withdrawAbsent,
  type LobbyEntry,
} from './lobby';

const GRACE = 15_000;

function entry(gameId: string, creatorUserId: string, invitee: LobbyEntry['invitee'] = null): LobbyEntry {
  return {
    gameId,
    creatorUserId,
    creator: { username: `nombre-${creatorUserId}`, elo: 1500 },
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 3 },
    category: 'blitz',
    handicap: null,
    creatorColor: 'white',
    invitee,
    createdAt: 1,
  };
}

const sample = [entry('g1', 'u1'), entry('g2', 'u2'), entry('g3', 'u1', { userId: 'u3', username: 'caro' })];
const sampleState = { entries: sample, live: [], correspondence: [] };

describe('lobbyViewFor', () => {
  it('sin sesión solo ve las abiertas', () => {
    const view = lobbyViewFor(sampleState, null);
    expect(view.open.map((e) => e.gameId)).toEqual(['g1', 'g2']);
    expect(view.incoming).toEqual([]);
    expect(view.outgoing).toEqual([]);
    expect(view.open.every((e) => !e.mine)).toBe(true);
  });

  it('marca las propias y separa desafíos recibidos y hechos', () => {
    const creator = lobbyViewFor(sampleState, 'u1');
    expect(creator.open.map((e) => [e.gameId, e.mine])).toEqual([['g1', true], ['g2', false]]);
    expect(creator.outgoing.map((e) => [e.gameId, e.invitee])).toEqual([['g3', 'caro']]);
    const invitee = lobbyViewFor(sampleState, 'u3');
    expect(invitee.incoming.map((e) => e.gameId)).toEqual(['g3']);
    expect(invitee.outgoing).toEqual([]);
  });

  it('un desafío ajeno no lo ve nadie más y no se filtran ids', () => {
    expect(lobbyViewFor(sampleState, 'u2').incoming).toEqual([]);
    expect(JSON.stringify(lobbyViewFor(sampleState, 'u1'))).not.toMatch(/userId|creatorUserId|u3/);
  });
});

describe('waitingLiveEntryOf', () => {
  const correspondence = (gameId: string, creatorUserId: string): LobbyEntry => ({
    ...entry(gameId, creatorUserId),
    timeControl: { kind: 'correspondence', daysPerMove: 3 },
    category: 'correspondence',
  });

  it('devuelve la entrada con reloj del creador, abierta o desafío', () => {
    expect(waitingLiveEntryOf(sampleState, 'u1')?.gameId).toBe('g1');
    expect(waitingLiveEntryOf({ entries: [sample[2]!] }, 'u1')?.gameId).toBe('g3');
    expect(waitingLiveEntryOf(sampleState, 'u2')?.gameId).toBe('g2');
  });

  it('no cuenta las de correspondencia ni las de otras personas', () => {
    const state = { entries: [correspondence('c1', 'u1'), entry('g2', 'u2')] };
    expect(waitingLiveEntryOf(state, 'u1')).toBeNull();
    expect(waitingLiveEntryOf(state, 'u9')).toBeNull();
  });
});

describe('alta y baja', () => {
  it('agregar con el mismo id reemplaza y quitar borra', () => {
    let state = addEntry(emptyLobby(), entry('g1', 'u1'));
    state = addEntry(state, entry('g1', 'u1'));
    expect(state.entries).toHaveLength(1);
    expect(removeEntry(state, 'g1').entries).toEqual([]);
  });
});

describe('presencia', () => {
  const base = { ...emptyLobby(), entries: [entry('g1', 'u1'), entry('g2', 'u2')] };

  it('anota desde cuándo falta cada creador sin pisar la marca anterior', () => {
    const first = syncPresence(base, new Set(['u2']), 100);
    expect(first.absentSince).toEqual({ u1: 100 });
    expect(syncPresence(first, new Set(['u2']), 500).absentSince).toEqual({ u1: 100 });
  });

  it('quien vuelve deja de figurar ausente', () => {
    const absent = syncPresence(base, new Set(), 100);
    expect(syncPresence(absent, new Set(['u1']), 200).absentSince).toEqual({ u2: 100 });
  });

  it('retira las entradas recién cumplido el plazo, no antes', () => {
    const absent = syncPresence(base, new Set(['u2']), 1000);
    expect(withdrawAbsent(absent, 1000 + GRACE - 1, GRACE).entries).toHaveLength(2);
    const after = withdrawAbsent(absent, 1000 + GRACE, GRACE);
    expect(after.entries.map((e) => e.gameId)).toEqual(['g2']);
    expect(after.absentSince).toEqual({});
  });

  it('calcula el próximo vencimiento', () => {
    expect(nextWithdrawal(base, GRACE)).toBeNull();
    const absent = syncPresence(base, new Set(), 1000);
    expect(nextWithdrawal(absent, GRACE)).toBe(1000 + GRACE);
  });
});

describe('partidas en curso', () => {
  const live = (gameId: string, startedAt = 1000): LiveEntry => ({
    gameId,
    white: { username: 'ana', elo: 1500 },
    black: { username: 'beto', elo: 1300 },
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 3 },
    category: 'blitz',
    handicap: null,
    startedAt,
  });

  it('al empezar sale de la espera (y de la ausencia) y pasa a en curso', () => {
    const waiting = syncPresence(addEntry(emptyLobby(), entry('g1', 'u1')), new Set(), 5);
    const started = startGame(waiting, 'g1', live('g1'));
    expect(started.entries).toEqual([]);
    expect(started.absentSince).toEqual({});
    expect(started.live.map((e) => e.gameId)).toEqual(['g1']);
  });

  it('empezar dos veces no duplica y terminar es idempotente', () => {
    let state = startGame(emptyLobby(), 'g1', live('g1'));
    state = startGame(state, 'g1', live('g1', 2000));
    expect(state.live).toHaveLength(1);
    const ended = endGame(state, 'g1');
    expect(ended.live).toEqual([]);
    expect(endGame(ended, 'g1')).toEqual(ended);
  });

  it('la vista las muestra a todos y sin ids de usuario', () => {
    const state = startGame(emptyLobby(), 'g1', live('g1'));
    expect(lobbyViewFor(state, null).live.map((e) => e.gameId)).toEqual(['g1']);
    expect(lobbyViewFor(state, 'u1').live).toHaveLength(1);
    expect(JSON.stringify(lobbyViewFor(state, null))).not.toMatch(/userId/);
  });

  it('descarta las que superan el tope de edad', () => {
    const state = startGame(startGame(emptyLobby(), 'g1', live('g1', 0)), 'g2', live('g2', 5000));
    expect(dropStale(state, LIVE_MAX_AGE_MS - 1).live).toHaveLength(2);
    expect(dropStale(state, LIVE_MAX_AGE_MS).live.map((e) => e.gameId)).toEqual(['g2']);
  });

  it('un estado guardado sin `live` ni `correspondence` se completa', () => {
    expect(normalizeLobby({ entries: [], absentSince: {} })).toEqual(emptyLobby());
  });
});

function startedCorrespondence(): LiveGameState {
  const created = createLiveGame({
    id: 'g1',
    timeControl: { kind: 'correspondence', daysPerMove: 3 },
    handicap: null,
    creator: { userId: 'u1', username: 'ana' },
    creatorColor: 'white',
    now: 1000,
  });
  const joined = joinLiveGame(created, { userId: 'u2', username: 'beto' }, {}, 1000);
  if (!joined.ok) throw new Error(joined.error);
  return joined.state;
}

describe('partidas por correspondencia', () => {
  const game = (gameId: string, toMove: 'white' | 'black', deadline: number, white = 'u1', black = 'u2'): CorrespondenceEntry => ({
    gameId,
    white: { userId: white, username: `nombre-${white}` },
    black: { userId: black, username: `nombre-${black}` },
    toMove,
    deadline,
  });
  const waiting = (gameId: string, creatorUserId: string, createdAt = 1000): LobbyEntry => ({
    ...entry(gameId, creatorUserId),
    timeControl: { kind: 'correspondence', daysPerMove: 3 },
    category: 'correspondence',
    createdAt,
  });

  it('al empezar sale de la espera y no va a la lista de en curso', () => {
    const state = setCorrespondence(addEntry(emptyLobby(), waiting('g1', 'u1')), game('g1', 'white', 500));
    expect(state.entries).toEqual([]);
    expect(state.live).toEqual([]);
    expect(state.correspondence.map((e) => e.gameId)).toEqual(['g1']);
  });

  it('cambiar el turno reemplaza la entrada de la misma partida', () => {
    let state = setCorrespondence(emptyLobby(), game('g1', 'white', 500));
    state = setCorrespondence(state, game('g1', 'black', 900));
    expect(state.correspondence).toEqual([game('g1', 'black', 900)]);
  });

  it('cada jugador ve solo las suyas, con rival, color y turno', () => {
    const state = setCorrespondence(setCorrespondence(emptyLobby(), game('g1', 'white', 500)), game('g2', 'white', 100, 'u3', 'u4'));
    expect(lobbyViewFor(state, 'u2').correspondence).toEqual([
      { gameId: 'g1', opponent: 'nombre-u1', color: 'black', myTurn: false, deadline: 500 },
    ]);
    expect(lobbyViewFor(state, 'u1').correspondence[0]).toMatchObject({ opponent: 'nombre-u2', color: 'white', myTurn: true });
    expect(lobbyViewFor(state, null).correspondence).toEqual([]);
    expect(lobbyViewFor(state, 'u9').correspondence).toEqual([]);
    expect(JSON.stringify(lobbyViewFor(state, 'u1'))).not.toMatch(/userId|u3|u4/);
  });

  it('ordena primero las que te tocan y por plazo', () => {
    let state = emptyLobby();
    state = setCorrespondence(state, game('rival-pronto', 'black', 100));
    state = setCorrespondence(state, game('mia-tarde', 'white', 900));
    state = setCorrespondence(state, game('mia-pronto', 'white', 300));
    state = setCorrespondence(state, game('rival-tarde', 'black', 800));
    expect(lobbyViewFor(state, 'u1').correspondence.map((g) => g.gameId)).toEqual([
      'mia-pronto',
      'mia-tarde',
      'rival-pronto',
      'rival-tarde',
    ]);
  });

  it('arma la entrada desde el estado de la partida', () => {
    const state = startedCorrespondence();
    expect(correspondenceEntryOf(state)).toEqual({
      gameId: 'g1',
      white: { userId: 'u1', username: 'ana' },
      black: { userId: 'u2', username: 'beto' },
      toMove: 'white',
      deadline: 1000 + 3 * MS_PER_DAY,
    });
    expect(correspondenceEntryOf({ ...state, status: 'finished' })).toBeNull();
    expect(correspondenceEntryOf({ ...state, correspondence: null })).toBeNull();
  });

  it('no aparecen en la lista de en curso', () => {
    expect(lobbyViewFor(setCorrespondence(emptyLobby(), game('g1', 'white', 5)), 'u1').live).toEqual([]);
  });

  it('terminar la saca y es idempotente', () => {
    const state = endGame(setCorrespondence(emptyLobby(), game('g1', 'white', 5)), 'g1');
    expect(state.correspondence).toEqual([]);
    expect(endGame(state, 'g1')).toEqual(state);
  });

  it('las esperas no se retiran por ausencia del creador y no se sigue su ausencia', () => {
    const state = addEntry(addEntry(emptyLobby(), waiting('g1', 'u1')), entry('g2', 'u1'));
    const absent = syncPresence(state, new Set(), 100);
    expect(absent.absentSince).toEqual({ u1: 100 });
    expect(withdrawAbsent(absent, 100 + GRACE, GRACE).entries.map((e) => e.gameId)).toEqual(['g1']);
    const onlyCorrespondence = syncPresence(addEntry(emptyLobby(), waiting('g1', 'u1')), new Set(), 100);
    expect(onlyCorrespondence.absentSince).toEqual({});
    expect(nextWithdrawal(onlyCorrespondence, GRACE)).toBe(1000 + CORRESPONDENCE_ENTRY_MAX_AGE_MS);
  });

  it('las esperas se descartan a los 14 días desde que se crearon', () => {
    const state = addEntry(emptyLobby(), waiting('g1', 'u1', 1000));
    expect(dropStale(state, 1000 + CORRESPONDENCE_ENTRY_MAX_AGE_MS - 1).entries).toHaveLength(1);
    expect(dropStale(state, 1000 + CORRESPONDENCE_ENTRY_MAX_AGE_MS).entries).toEqual([]);
  });

  it('el próximo vencimiento es el menor entre ausencias y esperas', () => {
    const state = syncPresence(addEntry(addEntry(emptyLobby(), waiting('g1', 'u1')), entry('g2', 'u2')), new Set(['u1']), 7000);
    expect(nextWithdrawal(state, GRACE)).toBe(7000 + GRACE);
  });
});
