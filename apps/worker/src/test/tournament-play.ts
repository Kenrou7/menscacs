import type { TournamentLiveGame, TournamentLiveView } from '@menscacs/core';
import type { App } from './app';
import { FakeSocket } from './room-ctx';
import type { Reply } from './tournament-clients';

export type Outcome = 'white' | 'black' | 'draw';

/** Dispara las alarmas de todas las salas que ya vencieron, hasta que no quede ninguna. */
export async function runAlarms(app: App): Promise<number> {
  let fired = 0;
  for (;;) {
    const rooms = [...app.games.rooms.values(), ...app.tournaments.rooms.values()];
    const due = rooms.find(({ ctx }) => ctx.alarm !== null && ctx.alarm <= app.state.now);
    if (!due) return fired;
    due.ctx.alarm = null;
    await due.room.alarm();
    fired += 1;
  }
}

export function userIdOf(app: App, name: string): string {
  return (app.db.sqlite.prepare('SELECT id FROM users WHERE username = ?').get(name) as { id: string }).id;
}

const SCHOLARS_MATE: [string, string][] = [
  ['e2', 'e4'], ['e7', 'e5'], ['d1', 'h5'], ['b8', 'c6'], ['f1', 'c4'], ['g8', 'f6'], ['h5', 'f7'],
];

/**
 * Termina la partida como lo haría la gente: ganan blancas con mate pastor, ganan negras porque
 * blancas abandona y tablas por acuerdo (con la oferta junto a la primera jugada).
 */
export async function finishGame(app: App, game: TournamentLiveGame, outcome: Outcome): Promise<void> {
  const room = app.games.roomFor(game.gameId).room;
  const white = new FakeSocket();
  const black = new FakeSocket();
  await room.connect(white, userIdOf(app, game.white));
  await room.connect(black, userIdOf(app, game.black));
  const send = (ws: FakeSocket, message: object): Promise<void> => room.webSocketMessage(ws, JSON.stringify(message));
  if (outcome === 'white') {
    for (const [i, [from, to]] of SCHOLARS_MATE.entries()) await send(i % 2 === 0 ? white : black, { type: 'move', from, to });
  } else if (outcome === 'black') {
    await send(white, { type: 'resign' });
  } else {
    await send(white, { type: 'move', from: 'e2', to: 'e4', offerDraw: true });
    await send(black, { type: 'accept_draw' });
  }
}

/** El torneo en vivo, tal como lo ve el usuario `name`. */
export async function liveFor(
  app: App,
  as: (name: string) => { get: (path: string) => Promise<Reply> },
  id: string,
  name: string,
): Promise<TournamentLiveView> {
  const live = (await as(name).get(`/api/tournaments/${id}`)).body.tournament?.live;
  if (!live) throw new Error('el torneo todavía no tiene vista en vivo');
  return live;
}
