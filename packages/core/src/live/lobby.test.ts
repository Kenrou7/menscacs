import { describe, expect, it } from 'vitest';
import {
  addEntry,
  emptyLobby,
  lobbyViewFor,
  nextWithdrawal,
  removeEntry,
  syncPresence,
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

describe('lobbyViewFor', () => {
  it('sin sesión solo ve las abiertas', () => {
    const view = lobbyViewFor(sample, null);
    expect(view.open.map((e) => e.gameId)).toEqual(['g1', 'g2']);
    expect(view.incoming).toEqual([]);
    expect(view.outgoing).toEqual([]);
    expect(view.open.every((e) => !e.mine)).toBe(true);
  });

  it('marca las propias y separa desafíos recibidos y hechos', () => {
    const creator = lobbyViewFor(sample, 'u1');
    expect(creator.open.map((e) => [e.gameId, e.mine])).toEqual([['g1', true], ['g2', false]]);
    expect(creator.outgoing.map((e) => [e.gameId, e.invitee])).toEqual([['g3', 'caro']]);
    const invitee = lobbyViewFor(sample, 'u3');
    expect(invitee.incoming.map((e) => e.gameId)).toEqual(['g3']);
    expect(invitee.outgoing).toEqual([]);
  });

  it('un desafío ajeno no lo ve nadie más y no se filtran ids', () => {
    expect(lobbyViewFor(sample, 'u2').incoming).toEqual([]);
    expect(JSON.stringify(lobbyViewFor(sample, 'u1'))).not.toMatch(/userId|creatorUserId|u3/);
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
  const base = { entries: [entry('g1', 'u1'), entry('g2', 'u2')], absentSince: {} };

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
