import { describe, expect, it } from 'vitest';
import { outcomeFor, PLAYER_GAMES_MAX_PAGE, parsePlayerGamesQuery } from './index';

function parse(query: string) {
  const values = new Map(query.split('&').map((pair) => pair.split('=') as [string, string]));
  return parsePlayerGamesQuery({ get: (name) => values.get(name) ?? null });
}

describe('outcomeFor', () => {
  it('ve el resultado desde el color del jugador', () => {
    expect(outcomeFor('white', 'finished', 'white')).toBe('win');
    expect(outcomeFor('black', 'finished', 'white')).toBe('loss');
    expect(outcomeFor('black', 'finished', 'black')).toBe('win');
    expect(outcomeFor('white', 'finished', 'black')).toBe('loss');
  });
  it('sin ganador son tablas, y las anuladas son anuladas', () => {
    expect(outcomeFor('white', 'finished', null)).toBe('draw');
    expect(outcomeFor('black', 'aborted', null)).toBe('aborted');
  });
});

describe('parsePlayerGamesQuery', () => {
  it('sin parámetros: primera página y sin filtros', () => {
    expect(parse('')).toEqual({ ok: true, value: { page: 1, result: null, category: null } });
    expect(parse('page=&result=&category=')).toEqual({ ok: true, value: { page: 1, result: null, category: null } });
  });
  it('lee página y filtros', () => {
    expect(parse('page=3&result=loss&category=blitz')).toEqual({
      ok: true,
      value: { page: 3, result: 'loss', category: 'blitz' },
    });
  });
  it('rechaza páginas inválidas o fuera de tope', () => {
    for (const page of ['0', '-1', '1.5', 'x', '1e2', String(PLAYER_GAMES_MAX_PAGE + 1)]) {
      expect(parse(`page=${page}`)).toEqual({ ok: false, error: 'invalid_query' });
    }
    expect(parse(`page=${PLAYER_GAMES_MAX_PAGE}`).ok).toBe(true);
  });
  it('rechaza filtros desconocidos', () => {
    expect(parse('result=won')).toEqual({ ok: false, error: 'invalid_query' });
    expect(parse('category=ajedrez')).toEqual({ ok: false, error: 'invalid_query' });
  });
});
