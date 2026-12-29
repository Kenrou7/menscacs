import { TournamentError } from './errors';
import { resultScore } from './scoring';
import type { GameResult, PlayerId, TournamentBye, TournamentGame, TournamentSystem } from './types';

export interface StandingsInput {
  system: TournamentSystem;
  /** Orden inicial. Desempata el orden de presentación entre puestos compartidos. */
  seeds: readonly PlayerId[];
  /**
   * Todas las partidas del fixture, también las pendientes (`result: null`):
   * en americano hacen falta para darle al rival las que pierde un retirado.
   */
  games: readonly TournamentGame[];
  byes: readonly TournamentBye[];
  withdrawn: readonly PlayerId[];
  /** Vueltas del americano (por defecto 1). */
  cycles?: 1 | 2;
}

export interface StandingRow {
  player: PlayerId;
  /** Puesto con empates compartidos (1, 1, 3). */
  rank: number;
  points: number;
  tiebreaks: {
    /** Solo americano: puntos en las partidas entre los empatados en puntos. */
    headToHead?: number;
    sonnebornBerger: number;
    /** Solo suizo. */
    buchholz?: number;
  };
  /** Partidas con resultado (incluye las ganadas por retiro del rival). */
  played: number;
  /** Retirado americano con menos de la mitad jugada: sus partidas no cuentan. */
  annulled: boolean;
}

export interface Decided {
  round: number;
  white: PlayerId;
  black: PlayerId;
  result: GameResult;
}

/**
 * Resuelve las partidas efectivas. En americano, un retirado con al menos la
 * mitad de sus partidas programadas ((n−1)×vueltas) jugadas pierde las que
 * faltan; con menos de la mitad se anulan todas las suyas. Si dos retirados
 * se debían una partida sin resultado, no suma para ninguno.
 */
export function effectiveGames(input: StandingsInput): { games: Decided[]; annulled: Set<PlayerId> } {
  const annulled = new Set<PlayerId>();
  const withdrawn = new Set(input.withdrawn);
  const decided = (g: TournamentGame): g is TournamentGame & { result: GameResult } => g.result !== null;
  if (input.system !== 'round-robin' || withdrawn.size === 0) {
    const games = input.games.filter(decided).map(({ round, white, black, result }) => ({ round, white, black, result }));
    return { games, annulled };
  }

  const scheduled = (input.seeds.length - 1) * (input.cycles ?? 1);
  const forfeiting = new Set<PlayerId>();
  for (const player of withdrawn) {
    const played = input.games.filter(
      (g) => decided(g) && (g.white === player || g.black === player),
    ).length;
    if (played * 2 >= scheduled) forfeiting.add(player);
    else annulled.add(player);
  }

  const games: Decided[] = [];
  for (const g of input.games) {
    if (annulled.has(g.white) || annulled.has(g.black)) continue;
    if (g.result !== null) {
      games.push({ round: g.round, white: g.white, black: g.black, result: g.result });
      continue;
    }
    const whiteOut = forfeiting.has(g.white);
    const blackOut = forfeiting.has(g.black);
    if (whiteOut !== blackOut) {
      games.push({ round: g.round, white: g.white, black: g.black, result: whiteOut ? 'black' : 'white' });
    }
  }
  return { games, annulled };
}

/**
 * Tabla de posiciones. Orden: puntos; luego, americano: resultado entre los
 * empatados y Sonneborn-Berger; suizo: Buchholz y Sonneborn-Berger. Si sigue
 * la igualdad se comparte puesto; se muestran por orden inicial. Los anulados
 * van al final, con puesto compartido (cantidad de no anulados + 1).
 */
export function computeStandings(input: StandingsInput): StandingRow[] {
  const known = new Set(input.seeds);
  if (known.size !== input.seeds.length) throw new TournamentError('duplicate_player');
  for (const g of input.games) {
    if (!known.has(g.white) || !known.has(g.black)) throw new TournamentError('unknown_player');
  }
  for (const b of input.byes) if (!known.has(b.player)) throw new TournamentError('unknown_player');

  const { games, annulled } = effectiveGames(input);
  const seedIndex = new Map(input.seeds.map((id, i) => [id, i]));
  const swiss = input.system === 'swiss';

  const points = new Map<PlayerId, number>(input.seeds.map((id) => [id, 0]));
  const played = new Map<PlayerId, number>(input.seeds.map((id) => [id, 0]));
  // Por jugador: lista de (rival, puntos obtenidos contra él).
  const faced = new Map<PlayerId, { opponent: PlayerId; score: number }[]>(
    input.seeds.map((id) => [id, []]),
  );
  for (const g of games) {
    for (const [me, opponent, color] of [
      [g.white, g.black, 'white'],
      [g.black, g.white, 'black'],
    ] as const) {
      const score = resultScore(g.result, color);
      points.set(me, (points.get(me) ?? 0) + score);
      played.set(me, (played.get(me) ?? 0) + 1);
      faced.get(me)?.push({ opponent, score });
    }
  }
  // El punto libre del suizo suma 1; el descanso del americano no suma.
  if (swiss) {
    for (const b of input.byes) points.set(b.player, (points.get(b.player) ?? 0) + 1);
  }

  const active = input.seeds.filter((id) => !annulled.has(id));
  const groupSize = new Map<number, PlayerId[]>();
  for (const id of active) {
    const key = points.get(id) ?? 0;
    groupSize.set(key, [...(groupSize.get(key) ?? []), id]);
  }

  interface Keys {
    row: StandingRow;
    sort: number[];
  }
  const keyed: Keys[] = active.map((id) => {
    const mine = faced.get(id) ?? [];
    const sonnebornBerger = mine.reduce((s, f) => s + (points.get(f.opponent) ?? 0) * f.score, 0);
    const tiebreaks: StandingRow['tiebreaks'] = { sonnebornBerger };
    let first: number;
    if (swiss) {
      tiebreaks.buchholz = mine.reduce((s, f) => s + (points.get(f.opponent) ?? 0), 0);
      first = tiebreaks.buchholz;
    } else {
      const tied = new Set(groupSize.get(points.get(id) ?? 0));
      tiebreaks.headToHead = mine
        .filter((f) => tied.has(f.opponent))
        .reduce((s, f) => s + f.score, 0);
      first = tiebreaks.headToHead;
    }
    const row: StandingRow = {
      player: id,
      rank: 0,
      points: points.get(id) ?? 0,
      tiebreaks,
      played: played.get(id) ?? 0,
      annulled: false,
    };
    return { row, sort: [row.points, first, sonnebornBerger] };
  });

  keyed.sort((a, b) => {
    const firstDiff = a.sort.map((v, i) => (b.sort[i] ?? 0) - v).find((d) => d !== 0);
    return firstDiff ?? (seedIndex.get(a.row.player) ?? 0) - (seedIndex.get(b.row.player) ?? 0);
  });
  keyed.forEach((k, i) => {
    const prev = keyed[i - 1];
    const same = prev !== undefined && prev.sort.every((v, j) => v === k.sort[j]);
    k.row.rank = same ? prev.row.rank : i + 1;
  });

  const rows = keyed.map((k) => k.row);
  for (const id of input.seeds) {
    if (!annulled.has(id)) continue;
    rows.push({
      player: id,
      rank: active.length + 1,
      points: 0,
      tiebreaks: swiss ? { sonnebornBerger: 0, buchholz: 0 } : { sonnebornBerger: 0, headToHead: 0 },
      played: 0,
      annulled: true,
    });
  }
  return rows;
}
