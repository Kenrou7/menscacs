import { describe, expect, it } from 'vitest';
import { applyAction, createLiveGame, joinLiveGame } from './live-game';
import { rematchOffer } from './rematch';
import type { LiveGameState } from './types';

const T0 = 1_000_000;
const HANDICAP = { percentPerStep: 20, eloPerStep: 200 };

function started(): LiveGameState {
  const created = createLiveGame({
    id: 'g1',
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 2 },
    handicap: HANDICAP,
    creator: { userId: 'u1', username: 'ana' },
    creatorColor: 'white',
    now: T0,
  });
  const joined = joinLiveGame(created, { userId: 'u2', username: 'beto' }, {}, T0);
  if (!joined.ok) throw new Error(joined.error);
  return joined.state;
}

function resigned(): LiveGameState {
  const res = applyAction(started(), 'u1', { type: 'resign' }, T0 + 1000);
  if (!res.ok) throw new Error(res.error);
  return res.state;
}

describe('rematchOffer', () => {
  it('invierte el color de quien la pide y conserva ritmo y handicap', () => {
    const state = resigned();
    expect(rematchOffer(state, 'u1')).toEqual({
      ok: true,
      offer: {
        existing: null,
        timeControl: state.timeControl,
        handicap: HANDICAP,
        color: 'black',
        opponent: { userId: 'u2', username: 'beto' },
      },
    });
    expect(rematchOffer(state, 'u2')).toMatchObject({ ok: true, offer: { color: 'white', opponent: { username: 'ana' } } });
  });

  it('devuelve la revancha ya guardada', () => {
    expect(rematchOffer({ ...resigned(), rematch: 'otra' }, 'u2')).toMatchObject({ ok: true, offer: { existing: 'otra' } });
  });

  it('no deja a quien no juega ni con la partida en curso', () => {
    expect(rematchOffer(resigned(), 'u3')).toMatchObject({ ok: false, error: 'not_a_player' });
    expect(rematchOffer(started(), 'u1')).toMatchObject({ ok: false, error: 'game_not_over' });
  });
});
