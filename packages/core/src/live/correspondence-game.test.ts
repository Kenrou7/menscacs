import { describe, expect, it } from 'vitest';
import { MS_PER_DAY } from '../clock/correspondence';
import { applyAction, createLiveGame, joinLiveGame, nextDeadline, settle } from './live-game';
import { parseCreateGameRequest } from './protocol';
import { rematchOffer } from './rematch';
import type { LiveGameState } from './types';
import { viewOf } from './view';

const T0 = 1_000_000;
const DAY = MS_PER_DAY;

function started(days = 3): LiveGameState {
  const created = createLiveGame({
    id: 'g1',
    timeControl: { kind: 'correspondence', daysPerMove: days },
    handicap: null,
    creator: { userId: 'u1', username: 'ana' },
    creatorColor: 'white',
    now: T0,
  });
  const joined = joinLiveGame(created, { userId: 'u2', username: 'beto' }, {}, T0);
  if (!joined.ok) throw new Error(joined.error);
  return joined.state;
}

const move = (state: LiveGameState, user: string, from: string, to: string, at: number) =>
  applyAction(state, user, { type: 'move', from, to }, at);

describe('partida por correspondencia', () => {
  it('al unirse el plazo de blancas arranca y no hay reloj ni plazo de primera jugada', () => {
    const state = started(3);
    expect(state.status).toBe('started');
    expect(state.category).toBe('correspondence');
    expect(state.clock).toBeNull();
    expect(state.firstMoveDeadline).toBeNull();
    expect(state.startingMs).toEqual({ white: 3 * DAY, black: 3 * DAY });
    expect(state.correspondence).toEqual({ daysPerMove: 3, deadline: T0 + 3 * DAY, toMove: 'white' });
    expect(nextDeadline(state, T0)).toBe(T0 + 3 * DAY);
  });

  it('no se anula por la primera jugada: a los 30 s sigue en curso', () => {
    const { state, changed } = settle(started(), T0 + 31_000);
    expect(changed).toBe(false);
    expect(state.status).toBe('started');
  });

  it('el plazo se renueva completo en cada jugada y guarda lo que quedaba', () => {
    const first = move(started(2), 'u1', 'e2', 'e4', T0 + DAY);
    expect(first.ok && first.state.correspondence).toEqual({ daysPerMove: 2, deadline: T0 + DAY + 2 * DAY, toMove: 'black' });
    expect(first.ok && first.state.moves[0]).toMatchObject({ clockMs: DAY, spentMs: DAY });
    if (!first.ok) throw new Error(first.error);
    const second = move(first.state, 'u2', 'e7', 'e5', T0 + DAY + 1000);
    expect(second.ok && second.state.correspondence?.deadline).toBe(T0 + DAY + 1000 + 2 * DAY);
    expect(second.ok && nextDeadline(second.state, T0 + DAY + 1000)).toBe(T0 + DAY + 1000 + 2 * DAY);
  });

  it('vencido el plazo pierde quien tenía el turno, aunque no se haya jugado', () => {
    const { state, changed } = settle(started(1), T0 + DAY);
    expect(changed).toBe(true);
    expect(state.status).toBe('finished');
    expect(state.result).toEqual({ winner: 'black', reason: 'timeout' });
    expect(state.endedAt).toBe(T0 + DAY);
  });

  it('un instante antes del plazo sigue en curso', () => {
    expect(settle(started(1), T0 + DAY - 1).changed).toBe(false);
  });

  it('mover vencido el plazo ya no vale: la partida quedó perdida', () => {
    const res = move(started(1), 'u1', 'e2', 'e4', T0 + DAY + 5);
    expect(res).toMatchObject({ ok: false, error: 'game_over' });
    expect(res.state.result).toEqual({ winner: 'black', reason: 'timeout' });
  });

  it('pierde las negras si se vence su plazo tras la jugada de blancas', () => {
    const first = move(started(1), 'u1', 'e2', 'e4', T0 + 1000);
    if (!first.ok) throw new Error(first.error);
    const { state } = settle(first.state, T0 + 1000 + DAY);
    expect(state.result).toEqual({ winner: 'white', reason: 'timeout' });
  });

  it('con el rival sin material para dar mate, el vencimiento es tablas', () => {
    const state = playLine(started(1), LINE_WHITE_KING_ALONE);
    expect(state.status).toBe('started');
    const { state: settled } = settle(state, state.correspondence?.deadline ?? 0);
    expect(settled.result).toEqual({ winner: null, reason: 'timeout_vs_insufficient_material' });
  });

  it('la vista expone el plazo y no el reloj; terminada no lo expone', () => {
    const state = started(3);
    const view = viewOf(state, T0 + 10);
    expect(view.clock).toBeNull();
    expect(view.deadline).toBe(T0 + 3 * DAY);
    expect(view.timeControl).toEqual({ kind: 'correspondence', daysPerMove: 3 });
    expect(viewOf(settle(state, T0 + 3 * DAY).state, T0 + 3 * DAY).deadline).toBeNull();
  });

  it('un estado guardado sin `correspondence` en una partida con reloj sigue igual', () => {
    expect(viewOf({ ...started(), correspondence: undefined }, T0).deadline).toBeNull();
  });

  it('con handicap no se puede crear', () => {
    expect(() =>
      createLiveGame({
        id: 'g',
        timeControl: { kind: 'correspondence', daysPerMove: 3 },
        handicap: { percentPerStep: 20, eloPerStep: 200 },
        creator: { userId: 'u1', username: 'ana' },
        creatorColor: 'white',
        now: T0,
      }),
    ).toThrow();
  });

  it('la revancha conserva los días por jugada y no lleva handicap', () => {
    const ended = settle(started(5), T0 + 5 * DAY).state;
    const offer = rematchOffer(ended, 'u1');
    expect(offer.ok && offer.offer).toMatchObject({
      timeControl: { kind: 'correspondence', daysPerMove: 5 },
      handicap: null,
      color: 'black',
    });
  });
});

describe('pedido de partida por correspondencia', () => {
  it.each([1, 14])('acepta %i días', (daysPerMove) => {
    const parsed = parseCreateGameRequest({ timeControl: { kind: 'correspondence', daysPerMove } });
    expect(parsed).toMatchObject({ ok: true, value: { timeControl: { kind: 'correspondence', daysPerMove }, handicap: null } });
  });
});

/** Blancas quedan solo con el rey y es el turno de negras. */
const LINE_WHITE_KING_ALONE =
  'f2f3 g8f6 a2a4 a7a6 c2c4 f6e4 a4a5 e4d2 b2b4 d2c4 a1a2 c4a5 h2h4 e7e5 e1f2 d8h4 f2e3 h4h1 d1d4 e5d4 e3e4 h1g2 e4e5 g2e2 a2e2 f8b4 b1a3 b4a3 c1e3 d4e3 e2d2 e3d2 f1b5 a6b5 f3f4 e8g8 f4f5 a5b3 e5d5 a3e7 g1f3 f8d8 d5e5 c7c6 f3e1 d2e1r e5f4 a8a3 f5f6 e7f6 f4g4'.split(
    ' ',
  );

function playLine(state: LiveGameState, ucis: readonly string[]): LiveGameState {
  let current = state;
  ucis.forEach((uci, i) => {
    const user = i % 2 === 0 ? 'u1' : 'u2';
    const promotion = uci.length > 4 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined;
    const action = { type: 'move' as const, from: uci.slice(0, 2), to: uci.slice(2, 4), ...(promotion && { promotion }) };
    const res = applyAction(current, user, action, T0 + (i + 1) * 1000);
    if (!res.ok) throw new Error(`${uci}: ${res.error}`);
    current = res.state;
  });
  return current;
}
