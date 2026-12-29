import type { PlayerGameEntry } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { es } from '../i18n/es';
import { formatEndedAt, gamesQuery, hasFilters, NO_FILTERS, outcomeKey, parseCategoryOption, parseResultOption, reasonKey } from './history';

function entry(overrides: Partial<PlayerGameEntry> = {}): PlayerGameEntry {
  return {
    id: 'g1',
    color: 'white',
    opponent: { username: 'beto', elo: 1300 },
    elo: 1500,
    category: 'blitz',
    timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
    status: 'finished',
    winner: 'white',
    reason: 'checkmate',
    outcome: 'win',
    moveCount: 20,
    endedAt: 0,
    ...overrides,
  };
}

describe('gamesQuery', () => {
  it('sin filtros solo manda la página', () => {
    expect(gamesQuery(NO_FILTERS, 1)).toBe('?page=1');
  });
  it('manda los filtros elegidos', () => {
    expect(gamesQuery({ result: 'loss', category: '' }, 2)).toBe('?page=2&result=loss');
    expect(gamesQuery({ result: 'draw', category: 'rapid' }, 3)).toBe('?page=3&result=draw&category=rapid');
  });
});

describe('filtros', () => {
  it('hasFilters distingue "todos" de un filtro puesto', () => {
    expect(hasFilters(NO_FILTERS)).toBe(false);
    expect(hasFilters({ result: 'win', category: '' })).toBe(true);
    expect(hasFilters({ result: '', category: 'bullet' })).toBe(true);
  });
  it('los valores desconocidos de un select vuelven a "todos"', () => {
    expect(parseResultOption('loss')).toBe('loss');
    expect(parseResultOption('xx')).toBe('');
    expect(parseCategoryOption('blitz')).toBe('blitz');
    expect(parseCategoryOption('xx')).toBe('');
  });
});

describe('textos', () => {
  it('cada resultado tiene su texto en los dos idiomas', () => {
    for (const outcome of ['win', 'loss', 'draw', 'aborted'] as const) {
      expect(es[outcomeKey(outcome)]).toBeTruthy();
      expect(en[outcomeKey(outcome)]).toBeTruthy();
    }
  });
  it('el motivo reutiliza las frases de la partida', () => {
    expect(reasonKey(entry())).toBe('game.result.checkmate.white');
    expect(reasonKey(entry({ winner: 'black', reason: 'timeout', outcome: 'loss' }))).toBe('game.result.timeout.black');
    expect(reasonKey(entry({ winner: null, reason: 'agreement', outcome: 'draw' }))).toBe('game.result.agreement');
    expect(reasonKey(entry({ status: 'aborted', winner: null, reason: 'no_first_move', outcome: 'aborted' }))).toBe('game.result.aborted');
    expect(reasonKey(entry({ reason: null }))).toBe('game.result.unknown');
  });
});

describe('formatEndedAt', () => {
  it('formatea según el idioma', () => {
    const ms = Date.UTC(2026, 0, 15, 12, 0);
    expect(formatEndedAt(ms, 'es')).toMatch(/ene/i);
    expect(formatEndedAt(ms, 'en')).toMatch(/Jan/);
  });
});
