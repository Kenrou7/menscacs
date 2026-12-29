import { standingsInputOf, standingsOf } from './fixture';
import { resultScore } from './scoring';
import type { TournamentRunState } from './run';
import { effectiveGames } from './standings';
import type { Color, GameResult, PlayerId } from './types';
import type { TournamentCrossCell } from './view';

/** Cuadro de cruces con ids de jugador (la vista los pasa a nombres). */
export interface CrosstableData {
  players: PlayerId[];
  cells: (TournamentCrossCell[] | null)[][];
}

const scoreOf = (result: GameResult, color: Color): TournamentCrossCell['score'] =>
  resultScore(result, color) as TournamentCrossCell['score'];

/**
 * Cuadro de cruces del americano, en el orden de la tabla. Usa las mismas partidas efectivas que la tabla:
 * lo que gana o pierde un retirado sin jugar figura sin partida y las de un anulado no figuran.
 * Una celda vacía es una partida sin jugar; en suizo no hay cuadro.
 */
export function crosstableOf(state: TournamentRunState): CrosstableData | null {
  if (state.system !== 'round-robin') return null;
  const players = standingsOf(state).map((row) => row.player);
  const column = new Map(players.map((id, i) => [id, i]));
  const gameIds = new Map(
    state.rounds.flatMap((r) => r.games).map((g) => [`${g.round}:${g.white}:${g.black}`, g.gameId] as const),
  );
  const found: { round: number; row: number; col: number; cell: TournamentCrossCell }[] = [];
  for (const g of effectiveGames(standingsInputOf(state)).games) {
    const white = column.get(g.white);
    const black = column.get(g.black);
    if (white === undefined || black === undefined) continue;
    const gameId = gameIds.get(`${g.round}:${g.white}:${g.black}`) ?? null;
    // Una partida jugada aparece una vez en cada fila: la de cada jugador.
    found.push({ round: g.round, row: white, col: black, cell: { score: scoreOf(g.result, 'white'), gameId } });
    found.push({ round: g.round, row: black, col: white, cell: { score: scoreOf(g.result, 'black'), gameId } });
  }
  found.sort((a, b) => a.round - b.round);
  const cells = players.map((_, row) => players.map((__, col): TournamentCrossCell[] | null => (row === col ? null : [])));
  for (const { row, col, cell } of found) cells[row]?.[col]?.push(cell);
  return { players, cells };
}
