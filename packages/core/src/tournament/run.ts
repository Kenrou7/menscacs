import { roundRobinSchedule } from './round-robin';
import { pairSwissRound } from './swiss';
import { buildSwissInput } from './swiss-state';
import type { GameResult, Pairing, PlayerId, ResultCorrection, RoundPairings, TournamentSystem } from './types';

/** Una partida de una ronda; `gameId` es el id de la partida en vivo. */
export interface RunGame {
  gameId: string;
  round: number;
  white: PlayerId;
  black: PlayerId;
  result: GameResult | null;
}

export interface RunRound {
  round: number;
  games: RunGame[];
  /** Sin rival: en suizo suma el punto libre; en americano solo descansa. */
  bye: PlayerId | null;
  startedAt: number;
}

/** `playing`: hay partidas en juego; `break`: descanso hasta `nextRoundAt`; `finished`: terminó. */
export type RunPhase = 'playing' | 'break' | 'finished';

/** JSON plano: se guarda tal cual en el storage del Durable Object. */
export interface TournamentRunState {
  system: TournamentSystem;
  /** Vueltas del americano (en suizo no se usa). */
  cycles: 1 | 2;
  /** Rondas del fixture: las configuradas en suizo; las del fixture completo en americano. */
  totalRounds: number;
  /** Orden inicial congelado. */
  seeds: PlayerId[];
  withdrawn: PlayerId[];
  /** Solo las rondas que se jugaron o se juegan: las que quedaron sin partidas no figuran. */
  rounds: RunRound[];
  /** Última ronda tratada, incluidas las que se salteó el americano por retiros. 0 = ninguna. */
  round: number;
  phase: RunPhase;
  nextRoundAt: number | null;
  breakMs: number;
  finishedAt: number | null;
  /** Correcciones del organizador, de la más vieja a la más nueva. Opcional: lo guardado antes no lo tiene. */
  corrections?: ResultCorrection[];
}

export interface RunConfig {
  system: TournamentSystem;
  /** Suizo: cantidad de rondas. Americano: cantidad de vueltas (1 o 2). */
  rounds: number;
  seeds: readonly PlayerId[];
  breakMs: number;
}

export interface RunStep {
  state: TournamentRunState;
  /** Partidas que hay que crear ahora. */
  launched: RunGame[];
}

export type NewId = () => string;

const isActive = (state: TournamentRunState, id: PlayerId): boolean => !state.withdrawn.includes(id);

/** Las partidas y el libre de una ronda, sin los retirados: su rival de ese día descansa. */
function planRound(state: TournamentRunState, round: number): { pairings: Pairing[]; bye: PlayerId | null } {
  if (state.system === 'swiss') {
    const active = state.seeds.filter((id) => isActive(state, id));
    if (active.length < 2) return { pairings: [], bye: null };
    const games = state.rounds.flatMap((r) => r.games);
    const byes = state.rounds.flatMap((r) => (r.bye === null ? [] : [{ round: r.round, player: r.bye }]));
    const input = buildSwissInput({ round, seeds: state.seeds, games, byes, withdrawn: state.withdrawn });
    const { pairings, bye } = pairSwissRound(input);
    return { pairings, bye };
  }
  const planned: RoundPairings | undefined = roundRobinSchedule(state.seeds, state.cycles)[round - 1];
  if (!planned) return { pairings: [], bye: null };
  const pairings = planned.pairings.filter((p) => isActive(state, p.white) && isActive(state, p.black));
  const bye = planned.bye !== null && isActive(state, planned.bye) ? planned.bye : null;
  return { pairings, bye };
}

/** ¿Queda alguna ronda por jugar? Suizo: faltan rondas y quedan 2 activos. Americano: alguna ronda futura tiene partidas. */
function hasMoreRounds(state: TournamentRunState): boolean {
  if (state.system === 'swiss') {
    return state.round < state.totalRounds && state.seeds.filter((id) => isActive(state, id)).length >= 2;
  }
  for (let round = state.round + 1; round <= state.totalRounds; round += 1) {
    if (planRound(state, round).pairings.length > 0) return true;
  }
  return false;
}

function finish(state: TournamentRunState, now: number): TournamentRunState {
  return { ...state, phase: 'finished', nextRoundAt: null, finishedAt: now };
}

/** Arma la próxima ronda con partidas; si ya no hay, termina el torneo. */
function launchNext(state: TournamentRunState, now: number, newId: NewId): RunStep {
  for (let round = state.round + 1; round <= state.totalRounds; round += 1) {
    const { pairings, bye } = planRound(state, round);
    if (pairings.length === 0) {
      if (state.system === 'swiss') break;
      continue; // americano: ronda vacía por retiros, se saltea
    }
    const games = pairings.map((p): RunGame => ({ gameId: newId(), round, white: p.white, black: p.black, result: null }));
    const next: TournamentRunState = {
      ...state,
      round,
      rounds: [...state.rounds, { round, games, bye, startedAt: now }],
      phase: 'playing',
      nextRoundAt: null,
    };
    return { state: next, launched: games };
  }
  return { state: finish(state, now), launched: [] };
}

/** Empieza el torneo con la ronda 1 ya lanzada. */
export function startRun(config: RunConfig, now: number, newId: NewId): RunStep {
  const cycles = config.system === 'round-robin' && config.rounds === 2 ? 2 : 1;
  const totalRounds =
    config.system === 'swiss' ? config.rounds : roundRobinSchedule(config.seeds, cycles).length;
  const initial: TournamentRunState = {
    system: config.system,
    cycles,
    totalRounds,
    seeds: [...config.seeds],
    withdrawn: [],
    rounds: [],
    round: 0,
    phase: 'playing',
    nextRoundAt: null,
    breakMs: config.breakMs,
    finishedAt: null,
    corrections: [],
  };
  return launchNext(initial, now, newId);
}

/**
 * Anota el resultado de una partida. Idempotente: repetirlo o mandar una partida ajena no cambia nada
 * (devuelve el mismo estado). Al cerrarse la última partida de la ronda sigue el descanso, o el final;
 * con descanso 0, `nextRoundAt` es ya y `advance` lanza la ronda de inmediato.
 */
export function recordResult(state: TournamentRunState, gameId: string, result: GameResult, now: number): TournamentRunState {
  const game = state.rounds.flatMap((r) => r.games).find((g) => g.gameId === gameId);
  if (!game || game.result !== null) return state;
  const rounds = state.rounds.map((r) => ({
    ...r,
    games: r.games.map((g) => (g.gameId === gameId ? { ...g, result } : g)),
  }));
  const next: TournamentRunState = { ...state, rounds };
  const current = rounds.at(-1);
  if (state.phase !== 'playing' || !current || current.games.some((g) => g.result === null)) return next;
  if (!hasMoreRounds(next)) return finish(next, now);
  return { ...next, phase: 'break', nextRoundAt: now + state.breakMs };
}

/** Lanza la ronda siguiente si el descanso ya terminó; si no, no hace nada. */
export function advance(state: TournamentRunState, now: number, newId: NewId): RunStep {
  if (state.phase !== 'break' || state.nextRoundAt === null || now < state.nextRoundAt) {
    return { state, launched: [] };
  }
  return launchNext(state, now, newId);
}

export interface WithdrawStep {
  state: TournamentRunState;
  /** Partida en juego del retirado: quien llama la abandona por él. */
  resign: string | null;
}

/** Retira a un jugador: no se lo empareja más (suizo) o no se juegan sus partidas futuras (americano). */
export function withdraw(state: TournamentRunState, playerId: PlayerId, now: number): WithdrawStep {
  if (state.phase === 'finished' || !state.seeds.includes(playerId) || state.withdrawn.includes(playerId)) {
    return { state, resign: null };
  }
  const next: TournamentRunState = { ...state, withdrawn: [...state.withdrawn, playerId] };
  const ongoing = state.phase === 'playing'
    ? state.rounds.at(-1)?.games.find((g) => g.result === null && (g.white === playerId || g.black === playerId))
    : undefined;
  // En el descanso, si ya no queda con quién jugar, el torneo termina ahora.
  if (state.phase === 'break' && !hasMoreRounds(next)) return { state: finish(next, now), resign: null };
  return { state: next, resign: ongoing?.gameId ?? null };
}
