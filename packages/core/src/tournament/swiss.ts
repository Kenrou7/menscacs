import { TournamentError } from './errors';
import type { Color, Pairing, PlayerId } from './types';

/**
 * Niveles de relajación, del más estricto al más laxo. Se prueba cada uno en
 * orden y se usa el primero que logra emparejar a todos.
 *  0 `strict`: sin rivales repetidos, sin punto libre repetido y sin que
 *    nadie quede con |blancas − negras| > 2 ni 3 colores iguales seguidos.
 *  1 `colors`: se descarta la restricción de colores.
 *  2 `byes`: además se permite repetir el punto libre.
 *  3 `rematches`: además se permiten revanchas (se prefieren las parejas que
 *    se enfrentaron menos veces). Siempre tiene solución con 2 o más jugadores.
 */
export const RELAXATION_LEVELS = ['strict', 'colors', 'byes', 'rematches'] as const;
export type RelaxationLevel = 0 | 1 | 2 | 3;

/** Tope de nodos de la búsqueda por nivel: evita colgarse en casos patológicos. */
export const SWISS_SEARCH_NODE_CAP = 100_000;

export interface SwissPlayer {
  id: PlayerId;
  /** Posición en el orden inicial (0 = cabeza de serie). */
  seed: number;
  score: number;
  /** Rivales ya enfrentados (con repeticiones si hubo revanchas). */
  opponents: PlayerId[];
  /** Colores con los que jugó, en orden de ronda. */
  colors: Color[];
  hadBye: boolean;
}

/**
 * Los retirados no se pasan: quien llama (ver `buildSwissInput`) los saca, y
 * así no se los empareja más aunque sus partidas jugadas sigan contando.
 */
export interface SwissRoundInput {
  round: number;
  players: SwissPlayer[];
}

export interface SwissRoundResult {
  pairings: Pairing[];
  bye: PlayerId | null;
  relaxation: RelaxationLevel;
}

const diff = (p: SwissPlayer): number =>
  p.colors.reduce((sum, c) => sum + (c === 'white' ? 1 : -1), 0);

/** ¿Puede `p` jugar con `color` sin romper la restricción estricta? */
function canTake(p: SwissPlayer, color: Color): boolean {
  if (Math.abs(diff(p) + (color === 'white' ? 1 : -1)) > 2) return false;
  const last = p.colors.slice(-2);
  return !(last.length === 2 && last[0] === color && last[1] === color);
}

/**
 * Colores preferidos de una pareja. `a` es el de mayor orden. Recibe blancas
 * quien tiene menos (blancas − negras); si empatan, quien jugó la última con
 * negras; si también, `a` en rondas impares y `b` en las pares.
 */
function preferredWhite(a: SwissPlayer, b: SwissPlayer, round: number): SwissPlayer {
  const da = diff(a);
  const db = diff(b);
  if (da !== db) return da < db ? a : b;
  const aBlack = a.colors.at(-1) === 'black';
  const bBlack = b.colors.at(-1) === 'black';
  if (aBlack !== bBlack) return aBlack ? a : b;
  return round % 2 === 1 ? a : b;
}

function meetCount(a: SwissPlayer, b: SwissPlayer): number {
  return a.opponents.filter((id) => id === b.id).length;
}

/** Pareja con colores asignados, o null si el nivel no la admite. */
function tryPair(a: SwissPlayer, b: SwissPlayer, level: RelaxationLevel, round: number): Pairing | null {
  if (level < 3 && meetCount(a, b) > 0) return null;
  const whitePlayer = preferredWhite(a, b, round);
  const blackPlayer = whitePlayer === a ? b : a;
  if (level > 0 || (canTake(whitePlayer, 'white') && canTake(blackPlayer, 'black'))) {
    return { white: whitePlayer.id, black: blackPlayer.id };
  }
  if (canTake(blackPlayer, 'white') && canTake(whitePlayer, 'black')) {
    return { white: blackPlayer.id, black: whitePlayer.id };
  }
  return null;
}

interface Budget {
  left: number;
}

/**
 * Búsqueda con retroceso: toma al de mayor orden que queda y le prueba rivales
 * en orden (el más cercano en el orden, o sea del mismo grupo de puntaje o el
 * vecino). En el nivel 3 prueba primero a los que menos veces enfrentó.
 */
function solve(rest: SwissPlayer[], level: RelaxationLevel, round: number, budget: Budget): Pairing[] | null {
  const first = rest[0];
  if (!first) return [];
  const others = rest.slice(1);
  const candidates = others.map((p, index) => ({ p, index }));
  if (level === 3) {
    candidates.sort((x, y) => meetCount(first, x.p) - meetCount(first, y.p) || x.index - y.index);
  }
  for (const { p, index } of candidates) {
    if (budget.left-- <= 0) return null;
    const pairing = tryPair(first, p, level, round);
    if (!pairing) continue;
    const remaining = others.filter((_, i) => i !== index);
    const tail = solve(remaining, level, round, budget);
    if (tail) return [pairing, ...tail];
    if (budget.left <= 0) return null;
  }
  return null;
}

function byeCandidates(order: SwissPlayer[], level: RelaxationLevel): (SwissPlayer | null)[] {
  if (order.length % 2 === 0) return [null];
  // De abajo hacia arriba: el de menos puntaje y peor orden inicial primero.
  const bottomUp = [...order].reverse();
  return level < 2 ? bottomUp.filter((p) => !p.hadBye) : bottomUp;
}

/**
 * Primera ronda (nadie jugó todavía): mitad superior contra inferior por orden
 * inicial (1 vs n/2+1, 2 vs n/2+2, …). El de arriba lleva blancas en los
 * tableros impares (1.º, 3.º, …) y negras en los pares, así el cabeza de serie
 * juega con blancas. Con cantidad impar, el último del orden queda libre.
 */
function pairFirstRound(order: SwissPlayer[]): SwissRoundResult {
  const bye = order.length % 2 === 1 ? (order.at(-1) ?? null) : null;
  const active = bye ? order.slice(0, -1) : order;
  const half = active.length / 2;
  const pairings: Pairing[] = [];
  for (let i = 0; i < half; i++) {
    const top = active[i]?.id;
    const bottom = active[i + half]?.id;
    if (top === undefined || bottom === undefined) continue;
    pairings.push(i % 2 === 0 ? { white: top, black: bottom } : { white: bottom, black: top });
  }
  return { pairings, bye: bye?.id ?? null, relaxation: 0 };
}

/**
 * Empareja una ronda suiza de forma determinista (misma entrada, misma
 * salida; no usa azar). Orden: puntaje descendente y luego orden inicial.
 * No es un sistema homologado por FIDE.
 */
export function pairSwissRound(input: SwissRoundInput): SwissRoundResult {
  const ids = new Set(input.players.map((p) => p.id));
  if (ids.size !== input.players.length) throw new TournamentError('duplicate_player');

  const order = [...input.players].sort((a, b) => b.score - a.score || a.seed - b.seed);
  const fresh = order.every((p) => p.opponents.length === 0 && p.score === order[0]?.score);
  if (fresh) return pairFirstRound(order);

  for (const level of [0, 1, 2, 3] as const) {
    const budget: Budget = { left: SWISS_SEARCH_NODE_CAP };
    for (const bye of byeCandidates(order, level)) {
      const rest = bye ? order.filter((p) => p !== bye) : order;
      const pairings = solve(rest, level, input.round, budget);
      if (pairings) return { pairings, bye: bye?.id ?? null, relaxation: level };
      if (budget.left <= 0) break;
    }
  }
  // Inalcanzable: el nivel 3 siempre encuentra solución con el primer camino.
  throw new TournamentError('too_few_players');
}
