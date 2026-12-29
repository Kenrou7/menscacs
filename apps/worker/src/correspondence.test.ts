import { describe, expect, it } from 'vitest';
import { MS_PER_DAY, type LiveGameView, type LobbyMessage } from '@menscacs/core';
import { createApp } from './test/app';
import { FakeSocket } from './test/room-ctx';

const CORRESPONDENCE = { kind: 'correspondence', daysPerMove: 3 };
type Body = { ok: boolean; error?: string; id?: string; game?: LiveGameView };

async function setup() {
  const app = createApp();
  const cookies = { ana: await app.loginAs('ana'), beto: await app.loginAs('beto') };
  const post = (who: keyof typeof cookies, path: string, payload?: unknown) =>
    app.call(path, {
      method: 'POST',
      headers: { cookie: cookies[who] },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
  const userId = (name: string): string =>
    (app.db.sqlite.prepare('SELECT id FROM users WHERE username = ?').get(name) as { id: string }).id;
  const created = (await (await post('ana', '/api/games', { timeControl: CORRESPONDENCE, color: 'white' })).json()) as Body;
  const id = created.id ?? '';
  const lobbyState = () =>
    app.lobby.ctx.data.get('lobby') as { entries: unknown[]; live: unknown[]; correspondence: { gameId: string; toMove: string }[] };
  const play = async (name: string, from: string, to: string): Promise<void> => {
    const ws = new FakeSocket();
    const room = app.games.roomFor(id).room;
    await room.connect(ws, userId(name));
    await room.webSocketMessage(ws, JSON.stringify({ type: 'move', from, to }));
  };
  return { app, post, id, userId, lobbyState, play };
}

describe('partidas por correspondencia', () => {
  it('se crea y se une sin reloj ni handicap, y no va a la lista de en curso', async () => {
    const { post, id, lobbyState } = await setup();
    const joined = (await (await post('beto', `/api/games/${id}/join`)).json()) as Body;
    expect(joined.game).toMatchObject({
      status: 'started',
      timeControl: CORRESPONDENCE,
      category: 'correspondence',
      clock: null,
      firstMoveDeadline: null,
      handicap: null,
    });
    expect(joined.game?.deadline).toBeGreaterThan(0);
    expect(lobbyState().live).toEqual([]);
    expect(lobbyState().correspondence.map((e) => [e.gameId, e.toMove])).toEqual([[id, 'white']]);
  });

  it('cada jugada le avisa al lobby de quién mueve y se la ve en la vista de cada jugador', async () => {
    const { app, post, id, lobbyState, play, userId } = await setup();
    await post('beto', `/api/games/${id}/join`);
    const watcher = new FakeSocket();
    await app.lobby.lobby().connect(watcher, userId('beto'));
    app.state.now += 1000;
    await play('ana', 'e2', 'e4');
    expect(lobbyState().correspondence.map((e) => e.toMove)).toEqual(['black']);
    const mine = (watcher.last as unknown as LobbyMessage).correspondence;
    expect(mine).toEqual([
      { gameId: id, opponent: 'ana', color: 'black', myTurn: true, deadline: app.state.now + 3 * MS_PER_DAY },
    ]);
  });

  it('vencido el plazo por la alarma pierde quien tenía el turno, se registra y sale del lobby', async () => {
    const { app, post, id, lobbyState } = await setup();
    await post('beto', `/api/games/${id}/join`);
    const room = app.games.roomFor(id);
    expect(room.ctx.alarm).toBe(app.state.now + 3 * MS_PER_DAY);
    app.state.now += 3 * MS_PER_DAY;
    await room.room.alarm();
    const rows = app.db.sqlite.prepare('SELECT status, winner, reason, category, time_control FROM games').all();
    expect(rows).toEqual([
      {
        status: 'finished',
        winner: 'black',
        reason: 'timeout',
        category: 'correspondence',
        time_control: JSON.stringify(CORRESPONDENCE),
      },
    ]);
    expect(lobbyState().correspondence).toEqual([]);
  });
});
