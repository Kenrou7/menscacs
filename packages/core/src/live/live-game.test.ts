import { describe, expect, it } from 'vitest';
import { applyAction, cancelLiveGame, createLiveGame, declineLiveGame, joinLiveGame, nextDeadline, settle } from './live-game';
import { viewOf } from './view';
import type { LiveAction, LiveGameState } from './types';

const T0 = 1_000_000;
const BLITZ = { kind: 'clock', baseMinutes: 5, incrementSeconds: 2 } as const;

function started(overrides: { handicap?: { percentPerStep: number; eloPerStep: number } | null; elos?: Record<string, number> } = {}): LiveGameState {
  const created = createLiveGame({
    id: 'g1',
    timeControl: BLITZ,
    handicap: overrides.handicap ?? null,
    creator: { userId: 'u1', username: 'ana' },
    creatorColor: 'white',
    now: T0,
  });
  const joined = joinLiveGame(created, { userId: 'u2', username: 'beto' }, overrides.elos ?? {}, T0);
  if (!joined.ok) throw new Error(joined.error);
  return joined.state;
}

const mv = (from: string, to: string, extra: Partial<LiveAction> = {}): LiveAction => ({ type: 'move', from, to, ...extra }) as LiveAction;

/** Juega una lista de jugadas UCI alternando, 1 s por jugada desde `at`. */
function play(state: LiveGameState, ucis: string[], at = T0 + 1000): LiveGameState {
  let current = state;
  ucis.forEach((uci, i) => {
    const user = current.moves.length % 2 === 0 ? 'u1' : 'u2';
    const promotion = uci.length > 4 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined;
    const res = applyAction(current, user, mv(uci.slice(0, 2), uci.slice(2, 4), { promotion }), at + i * 1000);
    if (!res.ok) throw new Error(`${uci}: ${res.error}`);
    current = res.state;
  });
  return current;
}

function expectError(res: ReturnType<typeof applyAction>, error: string): void {
  expect(res).toMatchObject({ ok: false, error });
}

describe('unirse', () => {
  it('fija Elo, tiempos y plazo de primera jugada', () => {
    const state = started();
    expect(state.status).toBe('started');
    expect(state.firstMoveDeadline).toBe(T0 + 30_000);
    expect(state.clock?.running).toBeNull();
    expect(state.startingMs).toEqual({ white: 300_000, black: 300_000 });
  });

  it('el creador no puede unirse a su partida', () => {
    const created = createLiveGame({ id: 'g', timeControl: BLITZ, handicap: null, creator: { userId: 'u1', username: 'ana' }, creatorColor: 'black', now: T0 });
    expect(joinLiveGame(created, { userId: 'u1', username: 'ana' }, {}, T0)).toMatchObject({ ok: false, error: 'own_game' });
  });

  it('una tercera persona no entra', () => {
    expect(joinLiveGame(started(), { userId: 'u3', username: 'cris' }, {}, T0)).toMatchObject({ ok: false, error: 'game_full' });
  });

  it('el creador negro deja al que se une con blancas', () => {
    const created = createLiveGame({ id: 'g', timeControl: BLITZ, handicap: null, creator: { userId: 'u1', username: 'ana' }, creatorColor: 'black', now: T0 });
    const joined = joinLiveGame(created, { userId: 'u2', username: 'beto' }, {}, T0);
    expect(joined.ok && joined.state.players.white?.userId).toBe('u2');
  });

  it('aplica el handicap: 2000 contra 1800 con base de 5 min juegan 4 y 5', () => {
    const state = started({ handicap: { percentPerStep: 20, eloPerStep: 200 }, elos: { u1: 2000, u2: 1800 } });
    expect(state.startingMs).toEqual({ white: 240_000, black: 300_000 });
    expect(state.players.white?.elo).toBe(2000);
  });
});

describe('jugadas', () => {
  it('rechaza jugada ilegal, fuera de turno, de no jugador y de espectador', () => {
    const state = started();
    expectError(applyAction(state, 'u1', mv('e2', 'e5'), T0 + 1000), 'illegal_move');
    expectError(applyAction(state, 'u2', mv('e7', 'e5'), T0 + 1000), 'not_your_turn');
    expectError(applyAction(state, 'u3', mv('e2', 'e4'), T0 + 1000), 'not_a_player');
    expectError(applyAction(state, null, mv('e2', 'e4'), T0 + 1000), 'not_a_player');
  });

  it('antes de que se una el rival no se juega', () => {
    const created = createLiveGame({ id: 'g', timeControl: BLITZ, handicap: null, creator: { userId: 'u1', username: 'ana' }, creatorColor: 'white', now: T0 });
    expectError(applyAction(created, 'u1', mv('e2', 'e4'), T0), 'not_started');
  });

  it('la primera jugada a 29,9 s vale y arranca el reloj de negras', () => {
    const res = applyAction(started(), 'u1', mv('e2', 'e4'), T0 + 29_900);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.firstMoveDeadline).toBeNull();
    expect(res.state.clock?.running).toBe('black');
    expect(res.state.moves[0]).toMatchObject({ san: 'e4', uci: 'e2e4', clockMs: 300_000, spentMs: 29_900 });
    expect(nextDeadline(res.state, T0 + 29_900)).toBe(T0 + 29_900 + 300_000);
  });

  it('a los 30 s la partida se anula y la jugada tardía devuelve el estado asentado', () => {
    const res = applyAction(started(), 'u1', mv('e2', 'e4'), T0 + 30_000);
    expectError(res, 'game_over');
    expect(res.state.status).toBe('aborted');
    expect(res.state.endedAt).toBe(T0 + 30_000);
    expect(res.state.moves).toHaveLength(0);
    expect(nextDeadline(res.state, T0 + 31_000)).toBeNull();
  });

  it('el incremento se suma y se mide el tiempo de cada jugada', () => {
    const state = play(started(), ['e2e4'], T0 + 1000);
    const res = applyAction(state, 'u2', mv('e7', 'e5'), T0 + 11_000);
    expect(res.ok && res.state.moves[1]).toMatchObject({ clockMs: 300_000 - 10_000 + 2000, spentMs: 10_000 });
    const white = res.ok ? applyAction(res.state, 'u1', mv('g1', 'f3'), T0 + 14_000) : res;
    expect(white.ok && white.state.moves[2]).toMatchObject({ clockMs: 300_000 - 3000 + 2000, spentMs: 3000 });
  });

  it('la jugada de quien ya perdió por tiempo se rechaza y la bandera queda asentada', () => {
    const state = play(started(), ['e2e4'], T0 + 1000);
    const res = applyAction(state, 'u2', mv('e7', 'e5'), T0 + 1000 + 300_001);
    expectError(res, 'game_over');
    expect(res.state.result).toEqual({ winner: 'white', reason: 'timeout' });
  });

  it('el jaque mate termina la partida y detiene el reloj', () => {
    const state = play(started(), ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(state.status).toBe('finished');
    expect(state.result).toEqual({ winner: 'black', reason: 'checkmate' });
    expect(state.clock?.running).toBeNull();
    expect(viewOf(state, T0 + 999_999).clock?.blackMs).toBe(state.clock?.remainingMs.black);
    expect(nextDeadline(state, T0 + 5000)).toBeNull();
  });

  it('con coronación, la jugada se rehace bien al reconstruir', () => {
    const state = play(started(), ['a2a4', 'b7b5', 'a4b5', 'a7a6', 'b5a6', 'c8b7', 'a6a7', 'g8f6']);
    const res = applyAction(state, 'u1', { type: 'move', from: 'a7', to: 'b8', promotion: 'q' }, T0 + 20_000);
    expect(res.ok && res.state.moves.at(-1)?.uci).toBe('a7b8q');
    if (res.ok) expect(viewOf(res.state, T0 + 20_000).fen).toContain('Q');
  });
});

describe('reloj', () => {
  it('cae la bandera sin acciones (settle)', () => {
    const state = play(started(), ['e2e4'], T0 + 1000);
    expect(settle(state, T0 + 1000 + 299_999).changed).toBe(false);
    const late = settle(state, T0 + 1000 + 400_000);
    expect(late.changed).toBe(true);
    expect(late.state.status).toBe('finished');
    expect(late.state.result).toEqual({ winner: 'white', reason: 'timeout' });
    expect(late.state.endedAt).toBe(T0 + 1000 + 300_000);
    expect(late.state.clock?.remainingMs.black).toBe(0);
    expect(settle(late.state, T0 + 999_999).changed).toBe(false);
  });

  it('si el rival no tiene material para dar mate, la bandera da tablas', () => {
    // Blancas quedan solo con el rey y es el turno de negras.
    const line =
      'f2f3 g8f6 a2a4 a7a6 c2c4 f6e4 a4a5 e4d2 b2b4 d2c4 a1a2 c4a5 h2h4 e7e5 e1f2 d8h4 f2e3 h4h1 d1d4 e5d4 e3e4 h1g2 e4e5 g2e2 a2e2 f8b4 b1a3 b4a3 c1e3 d4e3 e2d2 e3d2 f1b5 a6b5 f3f4 e8g8 f4f5 a5b3 e5d5 a3e7 g1f3 f8d8 d5e5 c7c6 f3e1 d2e1r e5f4 a8a3 f5f6 e7f6 f4g4';
    const state = play(started(), line.split(' '), T0 + 1000);
    expect(state.status).toBe('started');
    const late = settle(state, T0 + 1_000_000);
    expect(late.state.result).toEqual({ winner: null, reason: 'timeout_vs_insufficient_material' });
  });

  it('el estado sobrevive a JSON y sigue funcionando', () => {
    const state = play(started(), ['e2e4', 'e7e5'], T0 + 1000);
    const copy = JSON.parse(JSON.stringify(state)) as LiveGameState;
    expect(copy).toEqual(state);
    expect(applyAction(copy, 'u1', mv('g1', 'f3'), T0 + 5000).ok).toBe(true);
  });
});

describe('abandono y tablas', () => {
  it('abandonar vale antes de la primera jugada', () => {
    const res = applyAction(started(), 'u2', { type: 'resign' }, T0 + 1000);
    expect(res.ok && res.state.result).toEqual({ winner: 'white', reason: 'resignation' });
    expectError(applyAction(res.state, 'u1', mv('e2', 'e4'), T0 + 2000), 'game_over');
  });

  it('la oferta viaja con la jugada y se acepta', () => {
    const offered = applyAction(started(), 'u1', mv('e2', 'e4', { offerDraw: true }), T0 + 1000);
    expect(offered.ok && offered.state.drawOffer).toBe('white');
    if (!offered.ok) return;
    expectError(applyAction(offered.state, 'u1', { type: 'accept_draw' }, T0 + 2000), 'own_draw_offer');
    const accepted = applyAction(offered.state, 'u2', { type: 'accept_draw' }, T0 + 2000);
    expect(accepted.ok && accepted.state.result).toEqual({ winner: null, reason: 'agreement' });
    expect(accepted.ok && accepted.state.clock?.running).toBeNull();
  });

  it('se puede rechazar y después ya no hay oferta', () => {
    const offered = applyAction(started(), 'u1', mv('e2', 'e4', { offerDraw: true }), T0 + 1000);
    if (!offered.ok) throw new Error('x');
    const declined = applyAction(offered.state, 'u2', { type: 'decline_draw' }, T0 + 2000);
    expect(declined.ok && declined.state.drawOffer).toBeNull();
    if (!declined.ok) return;
    expectError(applyAction(declined.state, 'u2', { type: 'accept_draw' }, T0 + 3000), 'no_draw_offer');
    // Tras rehacer la partida la oferta rechazada no reaparece.
    expect(viewOf(declined.state, T0 + 3000).drawOffer).toBeNull();
  });

  it('la oferta vence cuando mueve el rival', () => {
    const offered = applyAction(started(), 'u1', mv('e2', 'e4', { offerDraw: true }), T0 + 1000);
    if (!offered.ok) throw new Error('x');
    const moved = applyAction(offered.state, 'u2', mv('e7', 'e5'), T0 + 2000);
    expect(moved.ok && moved.state.drawOffer).toBeNull();
    if (moved.ok) expectError(applyAction(moved.state, 'u1', { type: 'accept_draw' }, T0 + 3000), 'no_draw_offer');
  });

  it('reclamo de tablas por triple repetición, y antes no', () => {
    const cycle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    const early = play(started(), cycle);
    expectError(applyAction(early, 'u1', { type: 'claim_draw' }, T0 + 20_000), 'cannot_claim_draw');
    const state = play(started(), [...cycle, ...cycle]);
    expect(viewOf(state, T0 + 20_000).claimableDraw).toBe('threefold_repetition');
    const claimed = applyAction(state, 'u2', { type: 'claim_draw' }, T0 + 20_000);
    expect(claimed.ok && claimed.state.result).toEqual({ winner: null, reason: 'threefold_repetition' });
  });
});

describe('desafío por nombre', () => {
  const challenge = (): LiveGameState =>
    createLiveGame({
      id: 'g2',
      timeControl: BLITZ,
      handicap: null,
      creator: { userId: 'u1', username: 'ana' },
      creatorColor: 'white',
      invitee: { userId: 'u2', username: 'beto' },
      now: T0,
    });

  it('solo el desafiado puede aceptar', () => {
    const state = challenge();
    expect(joinLiveGame(state, { userId: 'u3', username: 'caro' }, {}, T0)).toMatchObject({ ok: false, error: 'not_invited' });
    expect(joinLiveGame(state, { userId: 'u1', username: 'ana' }, {}, T0)).toMatchObject({ ok: false, error: 'own_game' });
    expect(joinLiveGame(state, { userId: 'u2', username: 'beto' }, {}, T0)).toMatchObject({ ok: true });
  });

  it('el desafiado rechaza y la partida deja de aceptar gente', () => {
    const declined = declineLiveGame(challenge(), 'u2');
    expect(declined).toMatchObject({ ok: true, state: { status: 'declined' } });
    if (!declined.ok) return;
    expect(joinLiveGame(declined.state, { userId: 'u2', username: 'beto' }, {}, T0)).toMatchObject({ ok: false, error: 'declined' });
    expect(viewOf(declined.state, T0).status).toBe('declined');
    expect(nextDeadline(declined.state, T0)).toBeNull();
  });

  it('no rechaza quien no fue desafiado ni una partida ya empezada', () => {
    expect(declineLiveGame(challenge(), 'u1')).toMatchObject({ ok: false, error: 'not_invited' });
    expect(declineLiveGame(challenge(), 'u3')).toMatchObject({ ok: false, error: 'not_invited' });
    const open = createLiveGame({ id: 'g3', timeControl: BLITZ, handicap: null, creator: { userId: 'u1', username: 'ana' }, creatorColor: 'white', now: T0 });
    expect(declineLiveGame(open, 'u2')).toMatchObject({ ok: false, error: 'not_invited' });
    const accepted = joinLiveGame(challenge(), { userId: 'u2', username: 'beto' }, {}, T0);
    if (!accepted.ok) throw new Error(accepted.error);
    expect(declineLiveGame(accepted.state, 'u2')).toMatchObject({ ok: false, error: 'game_full' });
  });

  it('la vista muestra solo el nombre del desafiado; las partidas guardadas antes valen null', () => {
    expect(viewOf(challenge(), T0).invitee).toBe('beto');
    const old: LiveGameState = { ...challenge() };
    delete old.invitee;
    expect(viewOf(old, T0).invitee).toBeNull();
    expect(JSON.stringify(viewOf(challenge(), T0))).not.toMatch(/u2|userId/);
  });
});

describe('cancelar antes de empezar', () => {
  const waiting = (invitee: { userId: string; username: string } | null = null): LiveGameState =>
    createLiveGame({
      id: 'g4',
      timeControl: BLITZ,
      handicap: null,
      creator: { userId: 'u1', username: 'ana' },
      creatorColor: 'black',
      invitee,
      listed: invitee === null,
      now: T0,
    });

  it('el creador cancela, repetirlo no cambia nada y nadie puede aceptarla', () => {
    const cancelled = cancelLiveGame(waiting(), 'u1');
    expect(cancelled).toMatchObject({ ok: true, state: { status: 'cancelled' } });
    if (!cancelled.ok) return;
    expect(cancelLiveGame(cancelled.state, 'u1')).toEqual(cancelled);
    expect(joinLiveGame(cancelled.state, { userId: 'u2', username: 'beto' }, {}, T0)).toMatchObject({
      ok: false,
      error: 'cancelled',
    });
    expect(viewOf(cancelled.state, T0).status).toBe('cancelled');
    expect(nextDeadline(cancelled.state, T0)).toBeNull();
  });

  it('no cancela otra persona ni una partida ya empezada', () => {
    expect(cancelLiveGame(waiting(), 'u2')).toMatchObject({ ok: false, error: 'not_a_player' });
    const invitee = { userId: 'u2', username: 'beto' };
    expect(cancelLiveGame(waiting(invitee), 'u2')).toMatchObject({ ok: false, error: 'not_a_player' });
    const started = joinLiveGame(waiting(invitee), invitee, {}, T0);
    if (!started.ok) throw new Error(started.error);
    expect(cancelLiveGame(started.state, 'u1')).toMatchObject({ ok: false, error: 'game_full' });
  });

  it('el desafiado no puede rechazar una cancelada', () => {
    const invitee = { userId: 'u2', username: 'beto' };
    const cancelled = cancelLiveGame(waiting(invitee), 'u1');
    if (!cancelled.ok) throw new Error(cancelled.error);
    expect(declineLiveGame(cancelled.state, 'u2')).toMatchObject({ ok: false, error: 'cancelled' });
  });

  it('la vista dice si está publicada; lo guardado antes vale false', () => {
    expect(viewOf(waiting(), T0).listed).toBe(true);
    expect(viewOf(waiting({ userId: 'u2', username: 'beto' }), T0).listed).toBe(false);
    const old: LiveGameState = { ...waiting() };
    delete old.listed;
    expect(viewOf(old, T0).listed).toBe(false);
  });
});

describe('vista', () => {
  it('no incluye ids de usuario y calcula el reloj a la hora pedida', () => {
    const state = play(started(), ['e2e4'], T0 + 1000);
    const view = viewOf(state, T0 + 11_000);
    expect(JSON.stringify(view)).not.toMatch(/u1|u2|userId/);
    expect(view.players.white).toEqual({ username: 'ana', elo: 1200 });
    expect(view.clock).toEqual({ whiteMs: 300_000, blackMs: 290_000, running: 'black' });
    expect(view.turn).toBe('black');
    expect(view.serverNow).toBe(T0 + 11_000);
  });
});
