import { describe, expect, it } from 'vitest';
import {
  isValidRounds,
  maxSwissRounds,
  parseCorrectResultRequest,
  parseCreateTournamentRequest,
  parseRemovePlayerRequest,
  parseRoundsRequest,
  parseTournamentName,
  suggestedSwissRounds,
} from './config';

const valid = {
  name: 'Copa de verano',
  system: 'swiss',
  rounds: 5,
  timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 3 },
  breakMinutes: 2,
  handicap: null,
};

describe('parseCreateTournamentRequest', () => {
  it('acepta un pedido válido y recorta el nombre', () => {
    expect(parseCreateTournamentRequest({ ...valid, name: '  Copa de verano  ' })).toEqual({ ok: true, value: valid });
  });

  it('acepta handicap y toma null si falta', () => {
    const handicap = { percentPerStep: 20, eloPerStep: 200 };
    expect(parseCreateTournamentRequest({ ...valid, handicap })).toMatchObject({ ok: true, value: { handicap } });
    expect(parseCreateTournamentRequest({ ...valid, handicap: undefined })).toMatchObject({ ok: true, value: { handicap: null } });
  });

  it('rechaza lo que no es un objeto', () => {
    for (const raw of [null, undefined, 'x', 3, [], [valid]]) {
      expect(parseCreateTournamentRequest(raw)).toEqual({ ok: false, error: 'invalid_body' });
    }
  });

  it('el nombre va de 3 a 60 caracteres, ya recortado', () => {
    const name = (value: unknown) => parseCreateTournamentRequest({ ...valid, name: value }).ok;
    expect(name('ab')).toBe(false);
    expect(name('  ab  ')).toBe(false);
    expect(name('abc')).toBe(true);
    expect(name('a'.repeat(60))).toBe(true);
    expect(name('a'.repeat(61))).toBe(false);
    expect(name(`  ${'a'.repeat(60)}  `)).toBe(true);
    expect(name(42)).toBe(false);
    expect(name(undefined)).toBe(false);
    expect(name('con\nsalto')).toBe(false);
  });

  it('el sistema tiene que ser americano o suizo', () => {
    expect(parseCreateTournamentRequest({ ...valid, system: 'round-robin', rounds: 1 }).ok).toBe(true);
    expect(parseCreateTournamentRequest({ ...valid, system: 'knockout' }).ok).toBe(false);
    expect(parseCreateTournamentRequest({ ...valid, system: undefined }).ok).toBe(false);
  });

  it('las rondas del suizo van de 1 a 20 y las vueltas del americano, de 1 a 2', () => {
    const swiss = (rounds: unknown) => parseCreateTournamentRequest({ ...valid, rounds }).ok;
    expect([swiss(0), swiss(1), swiss(20), swiss(21), swiss(2.5), swiss('3')]).toEqual([false, true, true, false, false, false]);
    const robin = (rounds: unknown) => parseCreateTournamentRequest({ ...valid, system: 'round-robin', rounds }).ok;
    expect([robin(0), robin(1), robin(2), robin(3)]).toEqual([false, true, true, false]);
  });

  it('el descanso va de 0 a 5 minutos enteros', () => {
    const rest = (breakMinutes: unknown) => parseCreateTournamentRequest({ ...valid, breakMinutes }).ok;
    expect([rest(-1), rest(0), rest(5), rest(6), rest(1.5), rest('2'), rest(undefined)]).toEqual([
      false,
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
  });

  it('rechaza correspondencia y ritmos fuera de rango', () => {
    const tc = (timeControl: unknown) => parseCreateTournamentRequest({ ...valid, timeControl }).ok;
    expect(tc({ kind: 'correspondence', daysPerMove: 3 })).toBe(false);
    expect(tc({ kind: 'clock', baseMinutes: 0, incrementSeconds: 0 })).toBe(false);
    expect(tc({ kind: 'clock', baseMinutes: 181, incrementSeconds: 0 })).toBe(false);
    expect(tc({ kind: 'clock', baseMinutes: 180, incrementSeconds: 30 })).toBe(true);
    expect(tc({ kind: 'clock', baseMinutes: 1, incrementSeconds: 31 })).toBe(false);
    expect(tc(undefined)).toBe(false);
  });

  it('rechaza un handicap inválido', () => {
    const handicap = (value: unknown) => parseCreateTournamentRequest({ ...valid, handicap: value }).ok;
    expect(handicap({ percentPerStep: 0, eloPerStep: 200 })).toBe(false);
    expect(handicap({ percentPerStep: 20, eloPerStep: 0 })).toBe(false);
    expect(handicap({ percentPerStep: 20 })).toBe(false);
    expect(handicap('si')).toBe(false);
  });
});

describe('parseTournamentName', () => {
  it('devuelve el nombre recortado o null', () => {
    expect(parseTournamentName('  Liga  ')).toBe('Liga');
    expect(parseTournamentName(' a ')).toBeNull();
  });
});

describe('parseRoundsRequest', () => {
  it('usa el rango del sistema', () => {
    expect(parseRoundsRequest('swiss', { rounds: 20 })).toEqual({ ok: true, value: { rounds: 20 } });
    expect(parseRoundsRequest('swiss', { rounds: 21 })).toEqual({ ok: false, error: 'invalid_tournament' });
    expect(parseRoundsRequest('round-robin', { rounds: 2 }).ok).toBe(true);
    expect(parseRoundsRequest('round-robin', { rounds: 3 }).ok).toBe(false);
    expect(parseRoundsRequest('swiss', { rounds: '3' }).ok).toBe(false);
  });

  it('rechaza lo que no es un objeto', () => {
    expect(parseRoundsRequest('swiss', undefined)).toEqual({ ok: false, error: 'invalid_body' });
    expect(parseRoundsRequest('swiss', [])).toEqual({ ok: false, error: 'invalid_body' });
  });

  it('isValidRounds sigue el mismo rango', () => {
    expect(isValidRounds('swiss', 1)).toBe(true);
    expect(isValidRounds('swiss', 0)).toBe(false);
    expect(isValidRounds('round-robin', 2)).toBe(true);
  });
});

describe('parseRemovePlayerRequest', () => {
  it('pide un nombre de usuario válido', () => {
    expect(parseRemovePlayerRequest({ username: 'Beto_2' })).toEqual({ ok: true, value: { username: 'Beto_2' } });
    expect(parseRemovePlayerRequest({ username: 'a b' })).toEqual({ ok: false, error: 'invalid_tournament' });
    expect(parseRemovePlayerRequest({})).toEqual({ ok: false, error: 'invalid_tournament' });
    expect(parseRemovePlayerRequest(null)).toEqual({ ok: false, error: 'invalid_body' });
  });
});

describe('rondas de suizo', () => {
  it('el máximo evita repetir rivales: n-1 si es par, n si es impar, y nunca menos de 1', () => {
    expect([0, 1, 2, 3, 4, 5, 8, 9].map(maxSwissRounds)).toEqual([1, 1, 1, 3, 3, 5, 7, 9]);
  });

  it('la sugerencia es techo(log2(n)) sin pasar el máximo', () => {
    const cases: [number, number][] = [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 2],
      [4, 2],
      [5, 3],
      [8, 3],
      [9, 4],
      [16, 4],
      [17, 5],
    ];
    for (const [players, rounds] of cases) expect(suggestedSwissRounds(players), `${players} jugadores`).toBe(rounds);
  });

  it('la sugerencia nunca supera el máximo', () => {
    for (let n = 2; n <= 64; n += 1) expect(suggestedSwissRounds(n)).toBeLessThanOrEqual(maxSwissRounds(n));
  });
});

describe('parseCorrectResultRequest', () => {
  it('acepta una partida y un resultado', () => {
    for (const result of ['white', 'black', 'draw']) {
      expect(parseCorrectResultRequest({ gameId: 'abc', result })).toEqual({ ok: true, value: { gameId: 'abc', result } });
    }
  });

  it('rechaza lo que no es un cuerpo válido', () => {
    const bad = [
      null,
      'x',
      [],
      {},
      { gameId: '', result: 'draw' },
      { gameId: 'a'.repeat(65), result: 'draw' },
      { gameId: 3, result: 'draw' },
      { gameId: 'abc', result: 'tablas' },
      { gameId: 'abc' },
    ];
    for (const body of bad) expect(parseCorrectResultRequest(body)).toEqual({ ok: false, error: 'invalid_body' });
  });
});
