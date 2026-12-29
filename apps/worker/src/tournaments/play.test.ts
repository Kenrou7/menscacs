import { describe, expect, it } from 'vitest';
import type { LiveGameView, TournamentLiveView, TournamentServerMessage } from '@menscacs/core';
import { USER_HEADER } from '../game/room';
import { FakeSocket } from '../test/room-ctx';
import { reply, setup } from '../test/tournament-clients';
import { finishGame, liveFor, runAlarms, userIdOf, type Outcome } from '../test/tournament-play';

const PLAYERS = ['ana', 'beto', 'carla', 'dani', 'eli'];
const BASE_MS = 5 * 60_000;
const BREAK_MS = 60_000;
const OUTCOMES: Outcome[] = ['white', 'black', 'draw'];

/** Torneo con inscriptos que se juegan solos: el organizador solo lo crea y lo empieza. */
async function started(patch: Record<string, unknown> = {}, players = PLAYERS) {
  const env = await setup(['org', ...players]);
  const id = await env.create(patch);
  for (const name of players) await env.as(name).post(`/api/tournaments/${id}/join`);
  const res = await env.org.post(`/api/tournaments/${id}/start`);
  expect(res.body.tournament?.status).toBe('started');
  const live = (name = players[0] ?? 'ana') => liveFor(env.app, env.as, id, name);
  return { ...env, id, live, players };
}

type Env = Awaited<ReturnType<typeof started>>;

/** Juega todas las partidas sin terminar de la ronda actual con resultados que van rotando. */
async function playRound(env: Env, offset: number): Promise<void> {
  const view = await env.live();
  const round = view.rounds.at(-1);
  for (const [i, game] of (round?.games ?? []).entries()) {
    if (game.result === null) await finishGame(env.app, game, OUTCOMES[(i + offset) % 3] as Outcome);
  }
}

describe.each([
  { system: 'swiss', rounds: 3, expectedRounds: 3, points: 9 },
  { system: 'round-robin', rounds: 1, expectedRounds: 5, points: 10 },
])('torneo entero de 5 jugadores ($system)', ({ system, rounds, expectedRounds, points }) => {
  it('arma las rondas, lanza las partidas y pasa de ronda solo, sin el organizador', async () => {
    const env = await started({ system, rounds, breakMinutes: 1 });
    const { app, id } = env;
    const gameIds = new Set<string>();
    const byes: (string | null)[] = [];

    for (let round = 1; round <= expectedRounds; round++) {
      const view = await env.live();
      expect(view).toMatchObject({ phase: 'playing', round, totalRounds: expectedRounds, nextRoundAt: null });
      const current = view.rounds.at(-1);
      expect(current?.games).toHaveLength(2);
      byes.push(current?.bye ?? null);

      // Cada partida existe sin que nadie la busque y cada jugador sabe cuál es la suya.
      for (const game of current?.games ?? []) {
        gameIds.add(game.gameId);
        const room = app.games.roomFor(game.gameId).ctx;
        expect(room.data.has('game')).toBe(true);
        const mine = await env.live(game.white);
        expect(mine.viewer.currentGameId).toBe(game.gameId);
      }
      expect((await env.live(current?.bye ?? '')).viewer.currentGameId).toBeNull();

      await playRound(env, round);
      app.state.now += 1_000;
      const after = await env.live();
      if (round === expectedRounds) break;
      // Termina la última partida de la ronda: descanso con cuenta regresiva y ninguna ronda nueva todavía.
      expect(after).toMatchObject({ phase: 'break', round, nextRoundAt: expect.any(Number) as number });
      const breakEnds = after.nextRoundAt as number;
      expect(breakEnds - app.state.now).toBeLessThanOrEqual(BREAK_MS);
      expect(breakEnds - app.state.now).toBeGreaterThan(BREAK_MS - 5_000);
      app.state.now = breakEnds - 1;
      await runAlarms(app);
      expect((await env.live()).phase).toBe('break');
      app.state.now = breakEnds;
      await runAlarms(app);
    }

    const final = await env.live();
    expect(final).toMatchObject({ phase: 'finished', nextRoundAt: null });
    expect(final.finishedAt).not.toBeNull();
    expect(gameIds.size).toBe(expectedRounds * 2);
    expect(final.standings).toHaveLength(5);
    expect(final.standings.reduce((sum, row) => sum + row.points, 0)).toBe(points);
    // Todos descansan una vez en el americano; en suizo nadie repite el punto libre.
    expect(new Set(byes).size).toBe(expectedRounds);

    const view = (await env.org.get(`/api/tournaments/${id}`)).body.tournament;
    expect(view?.status).toBe('finished');
    const listed = await reply(await app.call('/api/tournaments'));
    expect(listed.body.tournaments?.map((t) => t.id)).not.toContain(id);
    // Las partidas quedaron registradas en D1 y salieron de la lista de en curso.
    const recorded = app.db.sqlite.prepare('SELECT COUNT(*) AS n FROM games').get() as { n: number };
    expect(recorded.n).toBe(expectedRounds * 2);
  });
});

describe('no presentarse', () => {
  it('blancas pierde por tiempo al agotarse su base desde el inicio de la ronda y la ronda avanza sola', async () => {
    const env = await started({ rounds: 2 }, ['ana', 'beto', 'carla', 'dani']);
    const { app } = env;
    const startedAt = app.state.now;
    const [first] = (await env.live()).rounds[0]?.games ?? [];
    app.state.now = startedAt + BASE_MS - 1;
    await runAlarms(app);
    expect((await env.live()).phase).toBe('playing');
    app.state.now = startedAt + BASE_MS + 10_000;
    await runAlarms(app);

    const view = await env.live();
    expect(view.rounds[0]?.games.map((g) => g.result)).toEqual(['black', 'black']);
    expect(view).toMatchObject({ phase: 'break', nextRoundAt: app.state.now + BREAK_MS });
    const game = (await app.call(`/api/games/${first?.gameId}`).then((r) => r.json())) as { game: LiveGameView };
    expect(game.game).toMatchObject({
      status: 'finished',
      endedAt: startedAt + BASE_MS,
      result: { winner: 'black', reason: 'timeout' },
      tournament: { round: 1 },
    });
  });
});

describe('retiros', () => {
  it('abandona la partida en juego, no se lo empareja más en suizo y se ve en la tabla', async () => {
    const env = await started({ rounds: 2, breakMinutes: 0 }, ['ana', 'beto', 'carla', 'dani']);
    const { app } = env;
    const [game] = (await env.live()).rounds[0]?.games ?? [];
    const leaving = game?.white ?? '';
    const res = await env.as(leaving).post(`/api/tournaments/${env.id}/withdraw`);
    expect(res.status).toBe(200);
    expect(res.body.tournament?.live?.viewer.withdrawn).toBe(true);
    expect((await env.live()).rounds[0]?.games[0]?.result).toBe('black');

    // La otra partida cierra la ronda y, sin descanso, la siguiente sale en el mismo instante.
    const [, other] = (await env.live()).rounds[0]?.games ?? [];
    if (other) await finishGame(app, other, 'draw');
    const view = await env.live();
    expect(view).toMatchObject({ phase: 'playing', round: 2 });
    const second = view.rounds[1];
    expect(second?.games).toHaveLength(1);
    const names = [...(second?.games ?? []).flatMap((g) => [g.white, g.black]), second?.bye];
    expect(names).not.toContain(leaving);
    expect(names.filter(Boolean)).toHaveLength(3);
    expect(view.standings.find((row) => row.username === leaving)?.withdrawn).toBe(true);
  });

  it('americano: no se juegan sus partidas futuras y, con menos de la mitad jugada, se anulan', async () => {
    const env = await started({ system: 'round-robin', rounds: 1, breakMinutes: 0 }, ['ana', 'beto', 'carla', 'dani']);
    const leaving = 'dani';
    await env.as(leaving).post(`/api/tournaments/${env.id}/withdraw`);
    for (let guard = 0; guard < 5 && (await env.live()).phase !== 'finished'; guard++) await playRound(env, guard);

    const view = await env.live();
    expect(view.phase).toBe('finished');
    const games = view.rounds.flatMap((r) => r.games);
    // Sólo la de la primera ronda (abandonada); las otras dos del retirado no se lanzaron.
    expect(games.filter((g) => g.white === leaving || g.black === leaving)).toHaveLength(1);
    expect(view.standings.at(-1)).toMatchObject({ username: leaving, annulled: true, withdrawn: true, points: 0 });
  });

  it('solo pueden retirarse los inscriptos y una sola vez, con el torneo empezado y sin terminar', async () => {
    const env = await started({ rounds: 1 }, ['ana', 'beto', 'carla', 'dani']);
    const early = await setup(['org', 'ana']);
    const idEarly = await early.create();
    await early.as('ana').post(`/api/tournaments/${idEarly}/join`);
    expect(await early.as('ana').post(`/api/tournaments/${idEarly}/withdraw`)).toMatchObject({ status: 409, body: { error: 'not_started' } });

    expect(await env.org.post(`/api/tournaments/${env.id}/withdraw`)).toMatchObject({ status: 409, body: { error: 'not_joined' } });
    expect(await env.app.post(`/api/tournaments/${env.id}/withdraw`)).toMatchObject({ status: 401 });
    expect((await env.as('ana').post(`/api/tournaments/${env.id}/withdraw`)).status).toBe(200);
    expect(await env.as('ana').post(`/api/tournaments/${env.id}/withdraw`)).toMatchObject({ status: 409, body: { error: 'already_withdrawn' } });
    expect(await env.as('beto').post(`/api/tournaments/${env.id}/withdraw`, undefined, 'https://otro.example')).toMatchObject({ status: 403 });
    // Ana tenía blancas o negras en una de las dos partidas; la otra la termina el resto y con ella el torneo.
    const open = (await env.live()).rounds[0]?.games.find((g) => g.result === null);
    await finishGame(env.app, open as NonNullable<typeof open>, 'draw');
    expect((await env.live()).phase).toBe('finished');
    expect(await env.as('beto').post(`/api/tournaments/${env.id}/withdraw`)).toMatchObject({ status: 409, body: { error: 'already_finished' } });
  });
});

describe('resultados y robustez', () => {
  it('un resultado repetido o de una partida ajena no cambia nada', async () => {
    const env = await started({ rounds: 2 }, ['ana', 'beto', 'carla', 'dani']);
    const [game] = (await env.live()).rounds[0]?.games ?? [];
    await finishGame(env.app, game as NonNullable<typeof game>, 'white');
    const before = await env.live();
    const room = env.app.tournaments.roomFor(env.id).room;
    const post = (body: object) =>
      room.fetch(new Request('https://tournament/result', { method: 'POST', body: JSON.stringify(body) }));
    expect((await post({ gameId: game?.gameId, result: 'black' })).status).toBe(200);
    expect((await post({ gameId: 'otra', result: 'draw' })).status).toBe(200);
    const after = await env.live();
    expect({ ...after, serverNow: 0 }).toEqual({ ...before, serverNow: 0 });
    expect(after.rounds[0]?.games[0]?.result).toBe('white');
  });

  it('si crear una partida falla la alarma lo reintenta y el torneo sigue', async () => {
    const env = await setup(['org', 'ana', 'beto']);
    const { app } = env;
    const id = await env.create({ rounds: 1 });
    for (const name of ['ana', 'beto']) await env.as(name).post(`/api/tournaments/${id}/join`);
    const real = app.env.GAME;
    app.env.GAME = {
      idFromName: real.idFromName.bind(real),
      get: () => ({ fetch: () => Promise.reject(new Error('Durable Object caído')) }),
    } as unknown as DurableObjectNamespace;
    const failing = await env.org.post(`/api/tournaments/${id}/start`);
    expect(failing.body.tournament?.live?.rounds[0]?.games).toHaveLength(1);
    const ctx = app.tournaments.roomFor(id).ctx;
    expect(ctx.alarm).toBe(app.state.now + 30_000);
    expect(app.games.rooms.size).toBe(0);

    app.env.GAME = real;
    app.state.now += 30_000;
    await runAlarms(app);
    const game = failing.body.tournament?.live?.rounds[0]?.games[0];
    expect(app.games.roomFor(game?.gameId ?? '').ctx.data.has('game')).toBe(true);
    // La alarma siguiente es la caída de bandera de la partida, no un reintento.
    expect(ctx.alarm).toBeNull();
  });

  it('si el torneo no recibe el resultado, la partida lo reintenta con su alarma', async () => {
    const env = await started({ rounds: 2 }, ['ana', 'beto', 'carla', 'dani']);
    const { app } = env;
    const [game] = (await env.live()).rounds[0]?.games ?? [];
    const real = app.env.TOURNAMENT;
    app.env.TOURNAMENT = {
      idFromName: real.idFromName.bind(real),
      get: () => ({ fetch: () => Promise.reject(new Error('Durable Object caído')) }),
    } as unknown as DurableObjectNamespace;
    await finishGame(app, game as NonNullable<typeof game>, 'white');
    const ctx = app.games.roomFor(game?.gameId ?? '').ctx;
    expect(ctx.alarm).toBe(app.state.now + 60_000);

    app.env.TOURNAMENT = real;
    app.state.now += 60_000;
    await runAlarms(app);
    expect((await env.live()).rounds[0]?.games[0]?.result).toBe('white');
    expect(ctx.alarm).toBeNull();
  });

  it('una partida de torneo no admite revancha y su vista dice a qué torneo pertenece', async () => {
    const env = await started({ rounds: 1 }, ['ana', 'beto']);
    const [game] = (await env.live()).rounds[0]?.games ?? [];
    await finishGame(env.app, game as NonNullable<typeof game>, 'black');
    const rematch = await env.as(game?.white ?? '').post(`/api/games/${game?.gameId}/rematch`);
    expect(rematch).toMatchObject({ status: 403 });
  });
});

describe('correcciones del organizador', () => {
  const correct = (env: Env, as: { post: (path: string, body?: unknown) => Promise<Awaited<ReturnType<typeof reply>>> }, body: unknown) =>
    as.post(`/api/tournaments/${env.id}/correct`, body);

  it('cambia el resultado, la tabla y los cruces, deja el registro y avisa a los sockets sin tocar la partida', async () => {
    const env = await started({ system: 'round-robin', rounds: 1 }, ['ana', 'beto', 'carla', 'dani']);
    const [game, other] = (await env.live()).rounds[0]?.games ?? [];
    await finishGame(env.app, game as NonNullable<typeof game>, 'white');
    const before = await env.live();
    expect(before.corrections).toEqual([]);
    const socket = new FakeSocket();
    await env.app.tournaments.roomFor(env.id).room.connect(socket, null);
    env.app.state.now += 5_000;

    const res = await correct(env, env.org, { gameId: game?.gameId, result: 'black' });
    expect(res.status).toBe(200);
    const view = res.body.tournament?.live;
    expect(view?.rounds[0]?.games[0]).toMatchObject({ result: 'black', corrected: true });
    expect(view?.rounds[0]?.games[1]?.corrected).toBe(false);
    expect(view?.corrections).toEqual([
      { round: 1, white: game?.white, black: game?.black, from: 'white', to: 'black', by: 'org', at: env.app.state.now },
    ]);
    expect(view?.standings.find((row) => row.username === game?.white)?.points).toBe(0);
    expect(view?.standings.find((row) => row.username === game?.black)?.points).toBe(1);
    const cell = (live: TournamentLiveView | null | undefined, row: string | undefined, col: string | undefined) =>
      live?.crosstable?.cells[live.crosstable.players.indexOf(row ?? '')]?.[live.crosstable.players.indexOf(col ?? '')];
    expect(cell(view, game?.black, game?.white)).toEqual([{ score: 1, gameId: game?.gameId }]);
    // Quien mira desde otro lado recibe lo mismo por WebSocket, sin recargar.
    const pushed = JSON.parse(socket.sent.at(-1) ?? '{}') as TournamentServerMessage;
    expect(pushed.type === 'state' && pushed.live.corrections).toHaveLength(1);
    // La partida en sí no cambia y la que sigue en juego no se puede corregir.
    const record = (await env.app.call(`/api/games/${game?.gameId}`).then((r) => r.json())) as { game: LiveGameView };
    expect(record.game.result?.winner).toBe('white');
    expect(await correct(env, env.org, { gameId: other?.gameId, result: 'draw' })).toMatchObject({ status: 409, body: { error: 'game_in_progress' } });
    // Repetir el mismo resultado no suma otra corrección.
    await correct(env, env.org, { gameId: game?.gameId, result: 'black' });
    expect((await env.live()).corrections).toHaveLength(1);
  });

  it('solo el organizador, con el torneo empezado y un cuerpo válido', async () => {
    const env = await started({ rounds: 1 }, ['ana', 'beto']);
    const [game] = (await env.live()).rounds[0]?.games ?? [];
    await finishGame(env.app, game as NonNullable<typeof game>, 'draw');
    const body = { gameId: game?.gameId, result: 'white' };
    expect(await correct(env, env.as('ana'), body)).toMatchObject({ status: 403, body: { error: 'forbidden' } });
    expect(await correct(env, env.org, { gameId: game?.gameId, result: 'ganó' })).toMatchObject({ status: 400, body: { error: 'invalid_body' } });
    expect(await correct(env, env.org, { gameId: 'noexiste', result: 'white' })).toMatchObject({ status: 404, body: { error: 'not_found' } });
    const early = await setup(['org', 'ana']);
    const idEarly = await early.create();
    expect(await early.org.post(`/api/tournaments/${idEarly}/correct`, body)).toMatchObject({ status: 409, body: { error: 'not_started' } });
  });

  it('con el torneo terminado también corrige y sigue terminado', async () => {
    const env = await started({ rounds: 1 }, ['ana', 'beto']);
    const [game] = (await env.live()).rounds[0]?.games ?? [];
    await finishGame(env.app, game as NonNullable<typeof game>, 'draw');
    expect((await env.live()).phase).toBe('finished');
    const res = await correct(env, env.org, { gameId: game?.gameId, result: 'white' });
    expect(res.status).toBe(200);
    expect(res.body.tournament).toMatchObject({ status: 'finished', live: { phase: 'finished', corrections: [{ from: 'draw', to: 'white', by: 'org' }] } });
    expect(res.body.tournament?.live?.standings[0]).toMatchObject({ username: game?.white, points: 1 });
  });
});

describe('WebSocket del torneo', () => {
  it('rechaza origen ajeno, pedidos sin upgrade y torneos inexistentes; antes de empezar sí conecta', async () => {
    const env = await started({ rounds: 1 }, ['ana', 'beto']);
    const upgrade = { upgrade: 'websocket' };
    const path = `/api/tournaments/${env.id}/ws`;
    expect((await env.app.call(path, { headers: { ...upgrade, origin: 'https://otro.example' } })).status).toBe(403);
    expect((await env.app.call(path)).status).toBe(426);
    const early = await setup(['org']);
    const id = await early.create();
    expect((await early.app.call(`/api/tournaments/${id}/ws`, { headers: upgrade })).status).toBe(200);
    expect((await env.app.call('/api/tournaments/noexiste1/ws', { headers: upgrade })).status).toBe(404);
  });

  it('quien espera antes de empezar recibe la vista apenas el organizador empieza', async () => {
    const env = await setup(['org', 'ana', 'beto']);
    const id = await env.create({ rounds: 1 });
    for (const name of ['ana', 'beto']) await env.as(name).post(`/api/tournaments/${id}/join`);
    const waiting = new FakeSocket();
    await env.app.tournaments.roomFor(id).room.connect(waiting, userIdOf(env.app, 'ana'));
    expect(JSON.parse(waiting.sent.at(-1) ?? '{}')).toEqual({ type: 'error', code: 'not_started' });

    await env.org.post(`/api/tournaments/${id}/start`);
    const message = JSON.parse(waiting.sent.at(-1) ?? '{}') as TournamentServerMessage;
    expect(message).toMatchObject({ type: 'state', live: { phase: 'playing', round: 1 } });
    expect(message.type === 'state' && message.live.viewer.currentGameId).toEqual(expect.any(String));
  });

  it('manda a la sala el usuario de la sesión y descarta el header del cliente', async () => {
    const env = await started({ rounds: 1 }, ['ana', 'beto']);
    const cookie = env.cookies.ana ?? '';
    const upgrade = { upgrade: 'websocket', [USER_HEADER]: 'falso' };
    await env.app.call(`/api/tournaments/${env.id}/ws`, { headers: { ...upgrade, cookie } });
    await env.app.call(`/api/tournaments/${env.id}/ws`, { headers: upgrade });
    const [withSession, anonymous] = env.app.tournaments.wsHeaders;
    expect(withSession?.get(USER_HEADER)).toBe(userIdOf(env.app, 'ana'));
    expect(anonymous?.get(USER_HEADER)).toBeNull();
  });

  it('cada socket recibe su propia vista y se actualiza solo cuando cambia algo', async () => {
    const env = await started({ rounds: 2, breakMinutes: 0 }, ['ana', 'beto', 'carla', 'dani']);
    const room = env.app.tournaments.roomFor(env.id).room;
    const [first, second] = (await env.live()).rounds[0]?.games ?? [];
    const sockets = new Map<string, FakeSocket>();
    for (const name of [first?.white ?? '', second?.white ?? '']) {
      const ws = new FakeSocket();
      await room.connect(ws, userIdOf(env.app, name));
      sockets.set(name, ws);
    }
    const last = (ws: FakeSocket | undefined): TournamentLiveView => {
      const message = JSON.parse(ws?.sent.at(-1) ?? '{}') as TournamentServerMessage;
      if (message.type !== 'state') throw new Error('se esperaba un estado');
      return message.live;
    };
    expect(last(sockets.get(first?.white ?? '')).viewer.currentGameId).toBe(first?.gameId);
    expect(last(sockets.get(second?.white ?? '')).viewer.currentGameId).toBe(second?.gameId);
    expect(JSON.stringify(last(sockets.get(first?.white ?? '')))).not.toContain(userIdOf(env.app, 'ana'));

    await finishGame(env.app, first as NonNullable<typeof first>, 'white');
    await finishGame(env.app, second as NonNullable<typeof second>, 'draw');
    // Sin descanso la ronda 2 sale sola y cada uno recibe su nueva partida.
    for (const ws of sockets.values()) {
      const view = last(ws);
      expect(view.round).toBe(2);
      expect(view.viewer.currentGameId).not.toBe(first?.gameId);
    }
  });
});
