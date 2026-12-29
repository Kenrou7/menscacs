import { describe, expect, it } from 'vitest';
import { parseClientMessage, parseCreateGameRequest } from './protocol';

describe('parseClientMessage', () => {
  it('acepta texto JSON y objetos', () => {
    expect(parseClientMessage('{"type":"resign"}')).toEqual({ ok: true, value: { type: 'resign' } });
    expect(parseClientMessage({ type: 'move', from: 'e2', to: 'e4', offerDraw: true })).toEqual({
      ok: true,
      value: { type: 'move', from: 'e2', to: 'e4', offerDraw: true },
    });
    expect(parseClientMessage({ type: 'move', from: 'a7', to: 'a8', promotion: 'q' }).ok).toBe(true);
    for (const type of ['accept_draw', 'decline_draw', 'claim_draw']) {
      expect(parseClientMessage({ type })).toEqual({ ok: true, value: { type } });
    }
  });

  it('rechaza lo mal formado', () => {
    const bad: unknown[] = [
      'no es json',
      null,
      42,
      [],
      {},
      { type: 'otra' },
      { type: 'move' },
      { type: 'move', from: 'i2', to: 'e4' },
      { type: 'move', from: 'e2', to: 'e9' },
      { type: 'move', from: 'e2', to: 'e4', promotion: 'k' },
      { type: 'move', from: 'e2', to: 'e4', offerDraw: 'si' },
      { type: 'move', from: 12, to: 'e4' },
    ];
    for (const raw of bad) expect(parseClientMessage(raw)).toEqual({ ok: false, error: 'invalid_message' });
  });

  it('descarta campos de más', () => {
    expect(parseClientMessage({ type: 'resign', userId: 'x' })).toEqual({ ok: true, value: { type: 'resign' } });
  });
});

describe('parseCreateGameRequest', () => {
  const clock = { kind: 'clock', baseMinutes: 5, incrementSeconds: 3 };

  it('arma el pedido con valores por defecto', () => {
    expect(parseCreateGameRequest({ timeControl: clock, color: 'black' })).toEqual({
      ok: true,
      value: { timeControl: clock, color: 'black', handicap: null, opponent: null, listed: false },
    });
    expect(parseCreateGameRequest({ timeControl: clock })).toMatchObject({ ok: true, value: { color: 'random' } });
    expect(parseCreateGameRequest({ timeControl: clock, handicap: { percentPerStep: 20, eloPerStep: 200 } })).toMatchObject({
      ok: true,
      value: { handicap: { percentPerStep: 20, eloPerStep: 200 } },
    });
  });

  it('acepta un desafío por nombre o la publicación en la lista', () => {
    expect(parseCreateGameRequest({ timeControl: clock, opponent: 'Beto_2' })).toMatchObject({
      ok: true,
      value: { opponent: 'Beto_2', listed: false },
    });
    expect(parseCreateGameRequest({ timeControl: clock, listed: true })).toMatchObject({
      ok: true,
      value: { opponent: null, listed: true },
    });
  });

  it('rechaza desafíos mal armados', () => {
    expect(parseCreateGameRequest({ timeControl: clock, opponent: 'a b' })).toEqual({ ok: false, error: 'invalid_opponent' });
    expect(parseCreateGameRequest({ timeControl: clock, opponent: 7 })).toEqual({ ok: false, error: 'invalid_opponent' });
    expect(parseCreateGameRequest({ timeControl: clock, opponent: 'beto', listed: true })).toEqual({
      ok: false,
      error: 'invalid_body',
    });
    expect(parseCreateGameRequest({ timeControl: clock, listed: 'si' })).toEqual({ ok: false, error: 'invalid_body' });
  });

  it('informa cada error', () => {
    const err = (body: unknown) => parseCreateGameRequest(body);
    expect(err(null)).toEqual({ ok: false, error: 'invalid_body' });
    expect(err({})).toEqual({ ok: false, error: 'invalid_time_control' });
    expect(err({ timeControl: { ...clock, baseMinutes: 0 } })).toEqual({ ok: false, error: 'invalid_time_control' });
    expect(err({ timeControl: { kind: 'clock', baseMinutes: '5', incrementSeconds: 0 } })).toEqual({ ok: false, error: 'invalid_time_control' });
    expect(err({ timeControl: { kind: 'correspondence', daysPerMove: 0 } })).toEqual({ ok: false, error: 'invalid_time_control' });
    expect(err({ timeControl: { kind: 'correspondence', daysPerMove: 15 } })).toEqual({ ok: false, error: 'invalid_time_control' });
    expect(err({ timeControl: { kind: 'correspondence', daysPerMove: 1.5 } })).toEqual({ ok: false, error: 'invalid_time_control' });
    expect(err({ timeControl: { kind: 'correspondence', daysPerMove: '3' } })).toEqual({ ok: false, error: 'invalid_time_control' });
    expect(err({ timeControl: { kind: 'correspondence', daysPerMove: 3 }, handicap: { percentPerStep: 20, eloPerStep: 200 } })).toEqual({
      ok: false,
      error: 'invalid_handicap',
    });
    expect(err({ timeControl: clock, color: 'rojo' })).toEqual({ ok: false, error: 'invalid_color' });
    expect(err({ timeControl: clock, handicap: { percentPerStep: 0, eloPerStep: 200 } })).toEqual({ ok: false, error: 'invalid_handicap' });
    expect(err({ timeControl: clock, handicap: 'si' })).toEqual({ ok: false, error: 'invalid_handicap' });
  });
});
