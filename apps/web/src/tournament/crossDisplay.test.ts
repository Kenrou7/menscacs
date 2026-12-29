import { describe, expect, it } from 'vitest';
import { CORRECTION_CHOICES, crossCellAriaKey, crossCellText, crossOutcomeKey, formatCorrectionTime } from './crossDisplay';

describe('crossCellText', () => {
  it('escribe 1, ½ o 0 y marca con asterisco lo que no tuvo partida', () => {
    expect(crossCellText({ score: 1, gameId: 'a' })).toBe('1');
    expect(crossCellText({ score: 0.5, gameId: 'a' })).toBe('½');
    expect(crossCellText({ score: 0, gameId: 'a' })).toBe('0');
    expect(crossCellText({ score: 1, gameId: null })).toBe('1*');
    expect(crossCellText({ score: 0, gameId: null })).toBe('0*');
  });
});

describe('claves de la celda', () => {
  it('dice el resultado con palabras y distingue lo ganado o perdido por retiro', () => {
    expect(crossOutcomeKey(1)).toBe('tournament.cross.outcome.win');
    expect(crossOutcomeKey(0.5)).toBe('tournament.cross.outcome.draw');
    expect(crossOutcomeKey(0)).toBe('tournament.cross.outcome.loss');
    expect(crossCellAriaKey({ score: 1, gameId: 'a' })).toBe('tournament.cross.cell.aria');
    expect(crossCellAriaKey({ score: 1, gameId: null })).toBe('tournament.cross.cell.forfeit');
  });
});

describe('formatCorrectionTime', () => {
  it('da fecha y hora cortas en el idioma pedido', () => {
    const at = Date.UTC(2026, 0, 31, 15, 5);
    const es = formatCorrectionTime(at, 'es');
    const en = formatCorrectionTime(at, 'en');
    expect(es).toMatch(/\d/);
    expect(en).toMatch(/\d/);
    expect(es).not.toBe(en);
  });
});

describe('CORRECTION_CHOICES', () => {
  it('ofrece los tres resultados', () => {
    expect([...CORRECTION_CHOICES].sort()).toEqual(['black', 'draw', 'white']);
  });
});
