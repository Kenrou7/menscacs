import { TournamentError } from './errors';
import { resultScore } from './scoring';
import type { SwissPlayer, SwissRoundInput } from './swiss';
import type { PlayerId, TournamentBye, TournamentGame } from './types';

export interface SwissStateArgs {
  /** Número de la ronda a emparejar. */
  round: number;
  /** Orden inicial (resultado de `seedPlayers`). */
  seeds: readonly PlayerId[];
  games: readonly TournamentGame[];
  byes: readonly TournamentBye[];
  /** Retirados: no entran al emparejamiento, pero sus partidas siguen contando. */
  withdrawn: readonly PlayerId[];
}

/**
 * Arma la entrada de `pairSwissRound` desde el historial. Una partida cuenta
 * como enfrentamiento y como color usado aunque aún no tenga resultado.
 */
export function buildSwissInput(args: SwissStateArgs): SwissRoundInput {
  const out = new Set(args.withdrawn);
  const players = new Map<PlayerId, SwissPlayer>();
  args.seeds.forEach((id, seed) => {
    if (out.has(id)) return;
    players.set(id, { id, seed, score: 0, opponents: [], colors: [], hadBye: false });
  });

  const known = new Set(args.seeds);
  const games = [...args.games].sort((a, b) => a.round - b.round);
  for (const game of games) {
    if (!known.has(game.white) || !known.has(game.black)) throw new TournamentError('unknown_player');
    const white = players.get(game.white);
    const black = players.get(game.black);
    if (white) {
      white.opponents.push(game.black);
      white.colors.push('white');
      if (game.result) white.score += resultScore(game.result, 'white');
    }
    if (black) {
      black.opponents.push(game.white);
      black.colors.push('black');
      if (game.result) black.score += resultScore(game.result, 'black');
    }
  }
  for (const bye of args.byes) {
    const player = players.get(bye.player);
    if (!player) continue;
    player.hadBye = true;
    player.score += 1;
  }
  return { round: args.round, players: [...players.values()] };
}
