import { describe, expect, it } from 'vitest';
import { translate, type MessageKey, type TranslateParams } from '../i18n';
import { breakLabel, playersLabel, roundsLabel } from './labels';

const t = (key: MessageKey, params?: TranslateParams): string => translate('es', key, params);

describe('etiquetas de torneo', () => {
  it('rondas en suizo y vueltas en americano, con singular', () => {
    expect(roundsLabel('swiss', 1, t)).toBe('1 ronda');
    expect(roundsLabel('swiss', 3, t)).toBe('3 rondas');
    expect(roundsLabel('round-robin', 1, t)).toBe('1 vuelta');
    expect(roundsLabel('round-robin', 2, t)).toBe('2 vueltas');
  });

  it('cantidad de inscriptos', () => {
    expect(playersLabel(0, t)).toBe('0 inscriptos');
    expect(playersLabel(1, t)).toBe('1 inscripto');
    expect(playersLabel(8, t)).toBe('8 inscriptos');
  });

  it('el descanso de 0 es "Sin descanso"', () => {
    expect(breakLabel(0, t)).toBe('Sin descanso');
    expect(breakLabel(5, t)).toBe('5 min');
  });
});
