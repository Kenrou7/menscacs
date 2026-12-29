import type { MatchResult, TournamentLiveView } from '@menscacs/core';
import type { MessageKey } from '../i18n';

/** Resultado en notación de ajedrez, desde el lado de las blancas; `null` mientras la partida sigue. */
export function resultLabel(result: MatchResult | null): string | null {
  if (result === null) return null;
  return { white: '1-0', black: '0-1', draw: '½-½' }[result];
}

/** El resultado dicho con palabras, para no depender solo del color ni de los símbolos. */
export const resultKey = (result: MatchResult): MessageKey => `tournament.live.result.${result}`;

/** Puntos con medios: `0`, `½`, `1`, `1½`. */
export function formatPoints(points: number): string {
  const whole = Math.floor(points);
  const half = points - whole >= 0.5 ? '½' : '';
  return whole === 0 && half !== '' ? half : `${whole}${half}`;
}

/** Lo que falta para la ronda siguiente (0 si ya pasó o si no hay descanso). `offset` = hora del servidor − local. */
export function countdownMs(live: TournamentLiveView, localNow: number, offset: number): number {
  if (live.nextRoundAt === null) return 0;
  return Math.max(0, live.nextRoundAt - (localNow + offset));
}

/** `m:ss`, redondeando hacia arriba: nunca muestra 0:00 antes de tiempo. */
export function formatCountdown(ms: number): string {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Ruta de la partida a la que hay que llevar a quien juega: la que le asignaron y todavía no conocía.
 * `known` es la partida con la que ya se encontraba al abrir la pantalla (para no sacarlo de donde está).
 */
export function gameToFollow(currentGameId: string | null, known: string | null): string | null {
  if (currentGameId === null || currentGameId === known) return null;
  return `/game/${encodeURIComponent(currentGameId)}`;
}

/** Se puede retirar quien está inscripto, no se retiró y el torneo sigue. */
export const canWithdraw = (joined: boolean, live: TournamentLiveView): boolean =>
  joined && !live.viewer.withdrawn && live.phase !== 'finished';

/** De dos vistas, la más reciente según la hora del servidor (la del WebSocket o la de la última carga). */
export function newerSnapshot<T extends { live: TournamentLiveView }>(a: T | null, b: T | null): T | null {
  if (a === null || b === null) return a ?? b;
  return b.live.serverNow > a.live.serverNow ? b : a;
}
