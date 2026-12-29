import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LiveGameState, LiveGameView } from '@menscacs/core';
import type { Env } from '../env';
import { createTestDb } from '../test/d1';
import { FakeContext, FakeSocket } from '../test/room-ctx';
import { GameRoom, RECORD_RETRY_MS } from './room';

const T0 = 1_800_000_000_000;
const BLITZ = { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 };

type Reply = { ok: true; game: LiveGameView } | { ok: false; error: string };

function setup() {
  const db = createTestDb();
  const users = [['u1', 'ana'], ['u2', 'beto'], ['u3', 'cris']] as const;
  for (const [id, name] of users) {
    db.sqlite.prepare('INSERT INTO users (id, username, username_lower, created_at) VALUES (?, ?, ?, ?)').run(id, name, name, T0);
  }
  const failure = { insert: false, lobby: false };
  // Lobby falso: guarda los avisos de fin y puede fallar.
  const lobbyCalls: string[] = [];
  const lobby = {
    idFromName: (name: string) => name,
    get: () => ({
      fetch: (url: string, init?: RequestInit) => {
        if (failure.lobby) return Promise.resolve(new Response('caído', { status: 503 }));
        lobbyCalls.push(`${new URL(url).pathname} ${String(init?.body)}`);
        return Promise.resolve(new Response('{"ok":true}'));
      },
    }),
  } as unknown as DurableObjectNamespace;
  const flaky = {
    prepare: (sql: string) => {
      if (failure.insert && sql.includes('INSERT INTO games')) throw new Error('D1 caído');
      return (db.d1 as unknown as { prepare: (s: string) => unknown }).prepare(sql);
    },
  } as unknown as D1Database;
  const clock = { now: T0 };
  const ctx = new FakeContext();
  const env = { DB: flaky, LOBBY: lobby, APP_ENV: 'local' } as unknown as Env;
  const room = new GameRoom(ctx, env, { fetch, now: () => clock.now, random: () => 0.5 });

  async function call(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<Reply> {
    const response = await room.fetch(
      new Request(`https://game${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }),
    );
    return (await response.json()) as Reply;
  }
  const create = (extra: Record<string, unknown> = {}) =>
    call('/create', {
      id: 'partida-1',
      timeControl: BLITZ,
      handicap: null,
      creator: { userId: 'u1', username: 'ana' },
      creatorColor: 'white',
      ...extra,
    });
  const join = (userId = 'u2', username = 'beto') => call('/join', { userId, username });
  async function connect(userId: string | null): Promise<FakeSocket> {
    const ws = new FakeSocket();
    await room.connect(ws, userId);
    return ws;
  }
  const send = (ws: FakeSocket, message: unknown) => room.webSocketMessage(ws, JSON.stringify(message));
  const rows = () => db.sqlite.prepare('SELECT * FROM games').all().map((row) => ({ ...row }) as Record<string, unknown>);
  const stored = () => ctx.data.get('game') as LiveGameState;
  return { db, ctx, room, clock, failure, lobbyCalls, call, create, join, connect, send, rows, stored };
}

afterEach(() => vi.restoreAllMocks());

describe('GameRoom: crear y unirse', () => {
  it('no hay partida hasta crearla y no se crea dos veces', async () => {
    const t = setup();
    expect(await t.call('/view')).toEqual({ ok: false, error: 'not_found' });
    expect(await t.join()).toEqual({ ok: false, error: 'not_found' });
    expect((await t.create()).ok).toBe(true);
    expect(await t.create()).toEqual({ ok: false, error: 'already_exists' });
  });

  it('toma el Elo declarado de la categoría y aplica el handicap', async () => {
    const t = setup();
    t.db.sqlite.prepare("INSERT INTO user_elo (user_id, category, elo) VALUES ('u1', 'blitz', 2000), ('u2', 'blitz', 1800), ('u2', 'rapid', 3000)").run();
    await t.create({ handicap: { percentPerStep: 20, eloPerStep: 200 } });
    const joined = await t.join();
    expect(joined.ok && joined.game.startingMs).toEqual({ white: 240_000, black: 300_000 });
    expect(joined.ok && joined.game.players.black?.elo).toBe(1800);
  });

  it('el creador no puede unirse y un tercero no entra a una partida llena', async () => {
    const t = setup();
    await t.create();
    expect(await t.join('u1', 'ana')).toEqual({ ok: false, error: 'own_game' });
    await t.join();
    expect(await t.join('u3', 'cris')).toEqual({ ok: false, error: 'game_full' });
  });

  it('dos usuarios que se unen a la vez: uno entra y el otro recibe game_full', async () => {
    const t = setup();
    await t.create();
    const results = await Promise.all([t.join('u2', 'beto'), t.join('u3', 'cris')]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, error: 'game_full' }]);
    expect(t.stored().players.black?.userId).toBe(results[0]?.ok ? 'u2' : 'u3');
  });

  it('al unirse se avisa al creador que está esperando conectado', async () => {
    const t = setup();
    await t.create();
    const creator = await t.connect('u1');
    expect(creator.last).toMatchObject({ type: 'state', game: { status: 'waiting' } });
    await t.join();
    expect(creator.last).toMatchObject({ type: 'state', game: { status: 'started' } });
  });
});

describe('GameRoom: desafío por nombre', () => {
  const invitee = { userId: 'u2', username: 'beto' };

  it('solo entra el desafiado y la vista muestra su nombre', async () => {
    const t = setup();
    const created = await t.create({ invitee });
    expect(created.ok && created.game.invitee).toBe('beto');
    expect(await t.join('u3', 'cris')).toEqual({ ok: false, error: 'not_invited' });
    expect((await t.join()).ok).toBe(true);
  });

  it('al rechazar se avisa a los conectados, no se registra y no deja alarma', async () => {
    const t = setup();
    await t.create({ invitee });
    const creator = await t.connect('u1');
    expect(await t.call('/decline', { userId: 'u3' })).toEqual({ ok: false, error: 'not_invited' });
    const declined = await t.call('/decline', { userId: 'u2' });
    expect(declined.ok && declined.game.status).toBe('declined');
    expect(creator.last).toMatchObject({ type: 'state', game: { status: 'declined' } });
    expect(await t.join()).toEqual({ ok: false, error: 'declined' });
    expect(t.rows()).toEqual([]);
    expect(t.ctx.alarm).toBeNull();
  });

  it('rechazar una partida inexistente o ya empezada falla', async () => {
    const t = setup();
    expect(await t.call('/decline', { userId: 'u2' })).toEqual({ ok: false, error: 'not_found' });
    await t.create({ invitee });
    await t.join();
    expect(await t.call('/decline', { userId: 'u2' })).toEqual({ ok: false, error: 'game_full' });
  });
});

describe('GameRoom: jugar por WebSocket', () => {
  it('valida, aplica y difunde cada jugada, y reprograma la alarma', async () => {
    const t = setup();
    await t.create();
    await t.join();
    expect(t.ctx.alarm).toBe(T0 + 30_000);
    const white = await t.connect('u1');
    const black = await t.connect('u2');
    const watcher = await t.connect(null);

    t.clock.now = T0 + 2000;
    await t.send(white, { type: 'move', from: 'e2', to: 'e4' });
    for (const ws of [white, black, watcher]) {
      expect(ws.last).toMatchObject({ type: 'state', game: { moves: [{ san: 'e4' }], turn: 'black' } });
    }
    expect(t.ctx.alarm).toBe(T0 + 2000 + 300_000);

    t.clock.now = T0 + 5000;
    await t.send(black, { type: 'move', from: 'e7', to: 'e5' });
    // Blancas no gastaron reloj en su primera jugada: les queda toda la base.
    expect(t.ctx.alarm).toBe(T0 + 5000 + 300_000);
    expect(t.ctx.alarmHistory).toHaveLength(4);
    expect(JSON.stringify(white.last)).not.toMatch(/u1|u2|userId/);
  });

  it('rechaza jugadas ilegales, fuera de turno, de espectadores y de otros usuarios', async () => {
    const t = setup();
    await t.create();
    await t.join();
    const white = await t.connect('u1');
    const black = await t.connect('u2');
    const watcher = await t.connect(null);
    const stranger = await t.connect('u3');
    const before = white.sent.length;

    await t.send(white, { type: 'move', from: 'e2', to: 'e5' });
    expect(white.messages.at(-2)).toEqual({ type: 'error', code: 'illegal_move' });
    await t.send(black, { type: 'move', from: 'e7', to: 'e5' });
    expect(black.messages.at(-2)).toEqual({ type: 'error', code: 'not_your_turn' });
    await t.send(watcher, { type: 'move', from: 'e2', to: 'e4' });
    expect(watcher.messages.at(-2)).toEqual({ type: 'error', code: 'not_a_player' });
    await t.send(stranger, { type: 'resign' });
    expect(stranger.messages.at(-2)).toEqual({ type: 'error', code: 'not_a_player' });
    // Cada error le llega solo a quien lo causó y el estado sigue siendo el mismo.
    expect(white.sent.length).toBe(before + 2);
    expect(t.stored().moves).toHaveLength(0);
  });

  it('un mensaje mal formado da invalid_message', async () => {
    const t = setup();
    await t.create();
    await t.join();
    const ws = await t.connect('u1');
    await t.room.webSocketMessage(ws, 'no es json');
    await t.send(ws, { type: 'move', from: 'z9', to: 'e4' });
    await t.room.webSocketMessage(ws, new ArrayBuffer(2));
    expect(ws.messages.slice(-3)).toEqual(Array(3).fill({ type: 'error', code: 'invalid_message' }));
  });

  it('abandonar termina la partida y queda registrada', async () => {
    const t = setup();
    await t.create();
    await t.join();
    const black = await t.connect('u2');
    t.clock.now = T0 + 1000;
    await t.send(black, { type: 'resign' });
    expect(black.last).toMatchObject({ game: { status: 'finished', result: { winner: 'white', reason: 'resignation' } } });
    expect(t.rows()).toHaveLength(1);
    expect(t.ctx.alarm).toBeNull();
  });

  it('una jugada tardía asienta la bandera caída, la difunde y la registra', async () => {
    const t = setup();
    await t.create();
    await t.join();
    const white = await t.connect('u1');
    const black = await t.connect('u2');
    t.clock.now = T0 + 1000;
    await t.send(white, { type: 'move', from: 'e2', to: 'e4' });
    t.clock.now = T0 + 1000 + 300_001;
    await t.send(black, { type: 'move', from: 'e7', to: 'e5' });
    expect(black.messages.at(-2)).toEqual({ type: 'error', code: 'game_over' });
    expect(white.last).toMatchObject({ game: { status: 'finished', result: { winner: 'white', reason: 'timeout' } } });
    expect(t.rows()).toHaveLength(1);
  });
});

describe('GameRoom: reconexión', () => {
  it('al reconectar recibe el estado completo, idéntico al último difundido', async () => {
    const t = setup();
    await t.create();
    await t.join();
    const first = await t.connect('u1');
    t.clock.now = T0 + 1500;
    await t.send(first, { type: 'move', from: 'g1', to: 'f3', offerDraw: true });
    const lastBroadcast = first.last;
    first.closed = true;

    const again = await t.connect('u1');
    expect(again.messages).toHaveLength(1);
    expect(again.messages[0]).toEqual(lastBroadcast);
    expect(again.messages[0]).toMatchObject({ game: { drawOffer: 'white', moves: [{ san: 'Nf3' }] } });
    expect(again.deserializeAttachment()).toEqual({ userId: 'u1' });
  });

  it('un socket que se cae no frena la difusión a los demás', async () => {
    const t = setup();
    await t.create();
    await t.join();
    const white = await t.connect('u1');
    const black = await t.connect('u2');
    black.send = () => {
      throw new Error('cerrado');
    };
    await t.send(white, { type: 'move', from: 'e2', to: 'e4' });
    expect(white.last).toMatchObject({ game: { moves: [{ san: 'e4' }] } });
  });
});

describe('GameRoom: alarma y registro', () => {
  it('la bandera cae sola sin nadie conectado y queda en D1', async () => {
    const t = setup();
    await t.create();
    await t.join();
    const white = await t.connect('u1');
    t.clock.now = T0 + 1000;
    await t.send(white, { type: 'move', from: 'e2', to: 'e4' });
    t.ctx.sockets.length = 0;

    t.clock.now = T0 + 1000 + 300_000;
    await t.room.alarm();
    expect(t.stored()).toMatchObject({ status: 'finished', recorded: true, result: { winner: 'white', reason: 'timeout' } });
    const [row] = t.rows();
    expect(row).toMatchObject({ id: 'partida-1', white_id: 'u1', black_id: 'u2', status: 'finished', winner: 'white', reason: 'timeout', category: 'blitz' });
    expect(JSON.parse(String(row?.moves))).toEqual([{ san: 'e4', uci: 'e2e4', clockMs: 300_000, spentMs: 1000 }]);
    expect(row).toMatchObject({ white_start_ms: 300_000, black_start_ms: 300_000, white_elo: 1200, ended_at: T0 + 1000 + 300_000 });
    expect(t.ctx.alarm).toBeNull();
  });

  it('si no se hace la primera jugada en 30 s se anula y queda registrada como anulada', async () => {
    const t = setup();
    await t.create();
    await t.join();
    const watcher = await t.connect(null);
    t.clock.now = T0 + 30_000;
    await t.room.alarm();
    expect(watcher.last).toMatchObject({ game: { status: 'aborted' } });
    expect(t.rows()).toMatchObject([{ status: 'aborted', winner: null, reason: 'no_first_move', moves: '[]' }]);
    expect(t.ctx.alarm).toBeNull();
  });

  it('una alarma adelantada solo reprograma', async () => {
    const t = setup();
    await t.create();
    await t.join();
    t.clock.now = T0 + 29_000;
    await t.room.alarm();
    expect(t.stored().status).toBe('started');
    expect(t.ctx.alarm).toBe(T0 + 30_000);
  });

  it('se registra una sola vez aunque corran más alarmas, mensajes o un registro perdido', async () => {
    const t = setup();
    await t.create();
    await t.join();
    const ws = await t.connect('u1');
    await t.send(ws, { type: 'resign' });
    await t.room.alarm();
    await t.send(ws, { type: 'resign' });
    expect(t.rows()).toHaveLength(1);
    // Aunque se perdiera la marca de registrada, el id no se duplica.
    t.ctx.data.set('game', { ...t.stored(), recorded: false });
    await t.room.alarm();
    expect(t.rows()).toHaveLength(1);
    expect(t.stored().recorded).toBe(true);
  });

  it('si D1 falla programa un reintento, avisa por error y luego registra', async () => {
    const t = setup();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await t.create();
    await t.join();
    const ws = await t.connect('u2');
    t.failure.insert = true;
    t.clock.now = T0 + 1000;
    await t.send(ws, { type: 'resign' });
    expect(error).toHaveBeenCalled();
    expect(t.rows()).toHaveLength(0);
    expect(t.stored()).toMatchObject({ status: 'finished', recorded: false });
    expect(t.ctx.alarm).toBe(T0 + 1000 + RECORD_RETRY_MS);

    t.failure.insert = false;
    t.clock.now = T0 + 1000 + RECORD_RETRY_MS;
    await t.room.alarm();
    expect(t.rows()).toHaveLength(1);
    expect(t.stored().recorded).toBe(true);
    expect(t.ctx.alarm).toBeNull();
  });

  it('al terminar avisa al lobby; si el aviso falla se reintenta con la alarma', async () => {
    const t = setup();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await t.create();
    await t.join();
    const ws = await t.connect('u2');
    t.failure.lobby = true;
    t.clock.now = T0 + 1000;
    await t.send(ws, { type: 'resign' });
    expect(error).toHaveBeenCalled();
    expect(t.lobbyCalls).toEqual([]);
    expect(t.stored()).toMatchObject({ status: 'finished', recorded: false });
    expect(t.ctx.alarm).toBe(T0 + 1000 + RECORD_RETRY_MS);

    t.failure.lobby = false;
    t.clock.now = T0 + 1000 + RECORD_RETRY_MS;
    await t.room.alarm();
    expect(t.lobbyCalls).toEqual(['/end {"gameId":"partida-1"}']);
    expect(t.rows()).toHaveLength(1);
    expect(t.stored().recorded).toBe(true);
  });
});

describe('revancha', () => {
  it('guarda el id solo si lo guardado coincide con lo esperado, sin difundir ni tocar la alarma', async () => {
    const t = setup();
    await t.create();
    await t.join();
    const ws = await t.connect('u1');
    await t.send(ws, { type: 'resign' });
    const sent = ws.sent.length;
    const alarms = t.ctx.alarmHistory.length;

    expect(await t.call('/rematch/set', { id: 'primera', previous: null })).toEqual({ ok: true, rematch: 'primera' });
    // Perdió la carrera: sigue la primera.
    expect(await t.call('/rematch/set', { id: 'segunda', previous: null })).toEqual({ ok: true, rematch: 'primera' });
    expect(await t.call('/rematch/set', { id: 'tercera', previous: 'primera' })).toEqual({ ok: true, rematch: 'tercera' });
    expect(t.stored().rematch).toBe('tercera');
    expect(ws.sent).toHaveLength(sent);
    expect(t.ctx.alarmHistory).toHaveLength(alarms);
  });

  it('pedirla distingue partida inexistente, no jugador y en curso', async () => {
    const t = setup();
    expect(await t.call('/rematch', { userId: 'u1' })).toEqual({ ok: false, error: 'not_found' });
    await t.create();
    await t.join();
    expect(await t.call('/rematch', { userId: 'u3' })).toEqual({ ok: false, error: 'not_a_player' });
    expect(await t.call('/rematch', { userId: 'u1' })).toEqual({ ok: false, error: 'game_not_over' });
  });
});
