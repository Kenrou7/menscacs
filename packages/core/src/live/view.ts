import { remainingMs } from '../clock/clock';
import { replay } from './replay';
import type { LiveGameState, LiveGameView } from './types';

/** Vista pública de la partida, calculada a `now`. No lleva ids de usuario. */
export function viewOf(state: LiveGameState, now: number): LiveGameView {
  const game = replay(state);
  const publicPlayer = (p: LiveGameState['players']['white']): { username: string; elo: number } | null =>
    p ? { username: p.username, elo: p.elo } : null;
  const { clock } = state;
  return {
    id: state.id,
    status: state.status,
    timeControl: state.timeControl,
    category: state.category,
    handicap: state.handicap,
    players: { white: publicPlayer(state.players.white), black: publicPlayer(state.players.black) },
    invitee: state.invitee?.username ?? null,
    listed: state.listed ?? false,
    startingMs: state.startingMs,
    moves: state.moves,
    fen: game.fen,
    turn: game.turn,
    isCheck: game.isCheck,
    clock: clock
      ? {
          whiteMs: remainingMs(clock, 'white', now),
          blackMs: remainingMs(clock, 'black', now),
          running: clock.running,
        }
      : null,
    serverNow: now,
    deadline: state.status === 'started' ? (state.correspondence?.deadline ?? null) : null,
    firstMoveDeadline: state.firstMoveDeadline,
    drawOffer: state.drawOffer,
    claimableDraw: state.status === 'started' ? game.claimableDraw() : null,
    result: state.result,
    endedAt: state.endedAt,
    tournament: state.tournament ?? null,
  };
}
