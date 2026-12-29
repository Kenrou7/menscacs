import type { LiveGameView } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import { deadlineRemainingMs, formatDuration, msUntil } from './deadline';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('formatDuration', () => {
  it('con días muestra días y horas', () => {
    expect(formatDuration(2 * DAY + 5 * HOUR + 59 * MIN)).toBe('2 d 5 h');
    expect(formatDuration(14 * DAY)).toBe('14 d 0 h');
  });

  it('con horas muestra horas y minutos', () => {
    expect(formatDuration(5 * HOUR + 12 * MIN + 59_000)).toBe('5 h 12 min');
    expect(formatDuration(DAY - 1)).toBe('23 h 59 min');
  });

  it('con minutos solo los minutos', () => {
    expect(formatDuration(12 * MIN)).toBe('12 min');
    expect(formatDuration(HOUR - 1)).toBe('59 min');
  });

  it('menos de un minuto, y nunca negativo', () => {
    expect(formatDuration(MIN - 1)).toBe('< 1 min');
    expect(formatDuration(0)).toBe('< 1 min');
    expect(formatDuration(-5000)).toBe('< 1 min');
  });

  it('trunca: nunca muestra más tiempo del que queda', () => {
    expect(formatDuration(DAY - 1)).not.toBe('1 d 0 h');
  });
});

describe('msUntil', () => {
  it('corrige con el desfase del servidor y no baja de 0', () => {
    expect(msUntil(10_000, 3000, 2000)).toBe(5000);
    expect(msUntil(10_000, 20_000, 0)).toBe(0);
  });
});

describe('deadlineRemainingMs', () => {
  const view = (patch: Partial<LiveGameView>): LiveGameView => ({ status: 'started', deadline: 10_000, ...patch }) as LiveGameView;

  it('cuenta lo que falta del plazo de quien tiene el turno', () => {
    expect(deadlineRemainingMs(view({}), 4000, 1000)).toBe(5000);
  });

  it('sin plazo por jugada o con la partida terminada no hay nada', () => {
    expect(deadlineRemainingMs(view({ deadline: null }), 0, 0)).toBeNull();
    expect(deadlineRemainingMs(view({ status: 'finished' }), 0, 0)).toBeNull();
  });
});
