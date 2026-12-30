import { describe, expect, it } from 'vitest';
import { LIVE_MAX_AGE_MS, LOBBY_GRACE_MS, type LobbyEntry, type LobbyMessage } from '@menscacs/core';
import type { Env } from '../env';
import { FakeContext, FakeSocket } from '../test/room-ctx';
import { Lobby } from './lobby';

const T0 = 1_800_000_000_000;

function entry(gameId: string, creatorUserId: string, invitee: LobbyEntry['invitee'] = null): LobbyEntry {
  return {
    gameId,
    creatorUserId,
    creator: { username: `nombre-${creatorUserId}`, elo: 1200 },
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
    category: 'blitz',
    handicap: null,
    creatorColor: 'white',
    invitee,
    createdAt: T0,
  };
}

function setup() {
  const ctx = new FakeContext();
  const clock = { now: T0 };
  const lobby = new Lobby(ctx, {} as Env, { fetch, now: () => clock.now, random: () => 0.5 });
  const post = (path: string, body: unknown) =>
    lobby.fetch(new Request(`https://lobby${path}`, { method: 'POST', body: JSON.stringify(body) }));
  const add = (e: LobbyEntry) => post('/add', e);
  const remove = (gameId: string) => post('/remove', { gameId });
  async function connect(userId: string | null): Promise<FakeSocket> {
    const ws = new FakeSocket();
    await lobby.connect(ws, userId);
    return ws;
  }
  async function leave(ws: FakeSocket): Promise<void> {
    ws.closed = true;
    await lobby.webSocketClose(ws);
  }
  const view = (ws: FakeSocket) => (ws.messages.at(-1) as unknown as LobbyMessage | undefined) ?? null;
  const openIds = (ws: FakeSocket) => view(ws)?.open.map((e) => e.gameId);
  return { ctx, clock, lobby, post, add, remove, connect, leave, view, openIds };
}

describe('Lobby: lista en vivo', () => {
  it('al conectar manda la lista actual', async () => {
    const t = setup();
    const ana = await t.connect('u1');
    await t.add(entry('g1', 'u1'));
    const watcher = await t.connect(null);
    expect(t.openIds(watcher)).toEqual(['g1']);
    expect(t.view(watcher)).toMatchObject({ type: 'lobby', incoming: [], outgoing: [] });
    expect(t.view(ana)?.open[0]).toMatchObject({ gameId: 'g1', mine: true });
  });

  it('las altas y bajas llegan a los conectados sin que pidan nada', async () => {
    const t = setup();
    await t.connect('u1');
    const watcher = await t.connect(null);
    expect(t.openIds(watcher)).toEqual([]);
    await t.add(entry('g1', 'u1'));
    expect(t.openIds(watcher)).toEqual(['g1']);
    await t.remove('g1');
    expect(t.openIds(watcher)).toEqual([]);
  });

  it('cada uno recibe su vista: desafíos recibidos y hechos, y no se filtran ids', async () => {
    const t = setup();
    const ana = await t.connect('u1');
    const beto = await t.connect('u2');
    const cris = await t.connect('u3');
    const anon = await t.connect(null);
    await t.add(entry('g1', 'u1', { userId: 'u2', username: 'beto' }));
    expect(t.view(ana)?.outgoing.map((e) => e.gameId)).toEqual(['g1']);
    expect(t.view(beto)?.incoming.map((e) => [e.gameId, e.invitee])).toEqual([['g1', 'beto']]);
    for (const other of [cris, anon]) {
      expect(t.view(other)).toMatchObject({ open: [], incoming: [], outgoing: [] });
    }
    expect(JSON.stringify(t.view(beto))).not.toMatch(/creatorUserId|userId|"u1"/);
  });

  it('rechaza una segunda partida con reloj del mismo creador y no la agrega', async () => {
    const t = setup();
    const watcher = await t.connect(null);
    await t.add(entry('g1', 'u1'));
    const res = await t.add(entry('g2', 'u1', { userId: 'u2', username: 'beto' }));
    expect([res.status, await res.json()]).toEqual([409, { ok: false, error: 'already_waiting', gameId: 'g1' }]);
    expect(t.openIds(watcher)).toEqual(['g1']);
    // Otra persona sí puede, y repetir el alta de la misma partida no cuenta como segunda.
    expect((await t.add(entry('g3', 'u3'))).status).toBe(200);
    expect((await t.add(entry('g1', 'u1'))).status).toBe(200);
    // Al retirarla se puede publicar otra.
    await t.remove('g1');
    expect((await t.add(entry('g2', 'u1'))).status).toBe(200);
  });

  it('las de correspondencia no tienen tope', async () => {
    const t = setup();
    const days = (gameId: string): LobbyEntry => ({
      ...entry(gameId, 'u1'),
      timeControl: { kind: 'correspondence', daysPerMove: 3 },
      category: 'correspondence',
    });
    await t.add(entry('g1', 'u1'));
    expect((await t.add(days('c1'))).status).toBe(200);
    expect((await t.add(days('c2'))).status).toBe(200);
  });

  it('quitar una partida que no está no difunde nada', async () => {
    const t = setup();
    const ws = await t.connect(null);
    const before = ws.sent.length;
    await t.remove('no-esta');
    expect(ws.sent).toHaveLength(before);
  });

  it('las conexiones de quien solo mira no escriben en el storage', async () => {
    const t = setup();
    await t.connect(null);
    await t.connect(null);
    expect(t.ctx.data.has('lobby')).toBe(false);
  });
});

describe('Lobby: retiro cuando el creador se va', () => {
  it('retira sus partidas recién pasado el plazo de gracia', async () => {
    const t = setup();
    const ana = await t.connect('u1');
    const watcher = await t.connect(null);
    await t.add(entry('g1', 'u1'));
    await t.add(entry('g2', 'u1', { userId: 'u2', username: 'beto' }));
    await t.leave(ana);
    expect(t.ctx.alarm).toBe(T0 + LOBBY_GRACE_MS);
    expect(t.openIds(watcher)).toEqual(['g1']);

    t.clock.now = T0 + LOBBY_GRACE_MS - 1;
    await t.lobby.alarm();
    expect(t.openIds(watcher)).toEqual(['g1']);

    t.clock.now = T0 + LOBBY_GRACE_MS;
    await t.lobby.alarm();
    expect(t.openIds(watcher)).toEqual([]);
    expect(t.ctx.alarm).toBeNull();
    expect((t.ctx.data.get('lobby') as { entries: unknown[] }).entries).toEqual([]);
  });

  it('si vuelve dentro del plazo se queda y la alarma se cancela', async () => {
    const t = setup();
    const ana = await t.connect('u1');
    await t.add(entry('g1', 'u1'));
    await t.leave(ana);
    t.clock.now = T0 + 5_000;
    const again = await t.connect('u1');
    expect(t.ctx.alarm).toBeNull();
    t.clock.now = T0 + LOBBY_GRACE_MS * 2;
    await t.lobby.alarm();
    expect(t.openIds(again)).toEqual(['g1']);
  });

  it('con otra pestaña abierta no se retira nada', async () => {
    const t = setup();
    const first = await t.connect('u1');
    await t.connect('u1');
    await t.add(entry('g1', 'u1'));
    await t.leave(first);
    expect(t.ctx.alarm).toBeNull();
  });

  it('si el creador no tiene socket al publicar, el mismo plazo corre desde el alta', async () => {
    const t = setup();
    const watcher = await t.connect(null);
    await t.add(entry('g1', 'u1'));
    expect(t.openIds(watcher)).toEqual(['g1']);
    t.clock.now = T0 + LOBBY_GRACE_MS;
    await t.lobby.alarm();
    expect(t.openIds(watcher)).toEqual([]);
  });

  it('un error de socket también cuenta como salida', async () => {
    const t = setup();
    const ana = await t.connect('u1');
    await t.add(entry('g1', 'u1'));
    ana.closed = true;
    await t.lobby.webSocketError(ana);
    expect(t.ctx.alarm).toBe(T0 + LOBBY_GRACE_MS);
  });

  it('quien se conecta pasado el plazo ya no ve las partidas vencidas', async () => {
    const t = setup();
    const ana = await t.connect('u1');
    await t.add(entry('g1', 'u1'));
    await t.leave(ana);
    t.clock.now = T0 + LOBBY_GRACE_MS + 1;
    const late = await t.connect(null);
    expect(t.openIds(late)).toEqual([]);
  });
});

describe('Lobby: partidas en curso', () => {
  const live = { gameId: 'g1', white: { username: 'ana', elo: 1200 }, black: { username: 'beto', elo: 1200 }, timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 }, category: 'blitz', handicap: null, startedAt: T0 };
  const liveIds = (t: ReturnType<typeof setup>, ws: FakeSocket) => t.view(ws)?.live.map((e) => e.gameId);

  it('empezar saca la espera y suma la en curso; terminar la saca, y repetirlo no difunde', async () => {
    const t = setup();
    const watcher = await t.connect(null);
    await t.add(entry('g1', 'u1'));
    await t.post('/start', { gameId: 'g1', live });
    expect(t.openIds(watcher)).toEqual([]);
    expect(liveIds(t, watcher)).toEqual(['g1']);
    await t.post('/end', { gameId: 'g1' });
    expect(liveIds(t, watcher)).toEqual([]);
    const before = watcher.sent.length;
    await t.post('/end', { gameId: 'g1' });
    expect(watcher.sent).toHaveLength(before);
  });

  it('un estado guardado antes de existir `live` sigue andando', async () => {
    const t = setup();
    t.ctx.data.set('lobby', { entries: [], absentSince: {} });
    const watcher = await t.connect(null);
    expect(liveIds(t, watcher)).toEqual([]);
  });

  it('descarta las que superan el tope de edad al asentar', async () => {
    const t = setup();
    const watcher = await t.connect(null);
    await t.post('/start', { gameId: 'g1', live });
    t.clock.now = T0 + LIVE_MAX_AGE_MS;
    await t.lobby.alarm();
    expect(liveIds(t, watcher)).toEqual([]);
  });
});

describe('Lobby: rutas', () => {
  it('rechaza lo que no conoce y el ws sin upgrade', async () => {
    const t = setup();
    expect((await t.lobby.fetch(new Request('https://lobby/otra'))).status).toBe(404);
    expect((await t.lobby.fetch(new Request('https://lobby/ws'))).status).toBe(426);
  });
});
