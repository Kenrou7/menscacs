import { CLOCK_PRESETS } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import {
  DAY_PRESETS,
  INITIAL_FORM,
  buildCreateRequest,
  createErrorKey,
  selectCustom,
  selectDays,
  selectMode,
  selectPreset,
  selectedTimeControl,
  type PlayFormState,
} from './form';
import { clockLabel } from './rhythm';

const custom = (patch: Partial<PlayFormState>): PlayFormState => ({ ...selectCustom(INITIAL_FORM), ...patch });

describe('estado inicial', () => {
  it('parte en 5+0, al azar y con el handicap apagado y sus valores por defecto cargados', () => {
    expect(INITIAL_FORM.handicap).toBe(false);
    expect(INITIAL_FORM.color).toBe('random');
    expect(INITIAL_FORM.percent).toBe('20');
    expect(INITIAL_FORM.elo).toBe('200');
    expect(selectedTimeControl(INITIAL_FORM)).toEqual({ kind: 'clock', baseMinutes: 5, incrementSeconds: 0 });
    expect(buildCreateRequest(INITIAL_FORM)).toEqual({
      ok: true,
      value: {
        timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
        color: 'random',
        handicap: null,
        opponent: null,
        listed: false,
      },
    });
  });
});

describe('cómo invitar', () => {
  it('publicar en partidas abiertas manda listed', () => {
    const result = buildCreateRequest({ ...INITIAL_FORM, invite: 'listed', opponent: 'ignorado' });
    expect(result.ok && [result.value.listed, result.value.opponent]).toEqual([true, null]);
  });

  it('desafiar manda el nombre sin espacios alrededor', () => {
    const result = buildCreateRequest({ ...INITIAL_FORM, invite: 'user', opponent: ' Beto_2 ' });
    expect(result.ok && [result.value.listed, result.value.opponent]).toEqual([false, 'Beto_2']);
  });

  it('valida el nombre con las reglas de usuario; por link no se pide', () => {
    for (const opponent of ['', 'ab', 'a b', 'x'.repeat(21), 'ñandú']) {
      expect(buildCreateRequest({ ...INITIAL_FORM, invite: 'user', opponent })).toEqual({
        ok: false,
        errors: { opponent: 'play.error.opponent' },
      });
    }
    expect(buildCreateRequest({ ...INITIAL_FORM, invite: 'link', opponent: '' }).ok).toBe(true);
  });
});

describe('createErrorKey', () => {
  it('cada error conocido tiene su mensaje y el resto uno genérico', () => {
    expect(createErrorKey('unauthorized')).toBe('auth.error.unauthorized');
    expect(createErrorKey('user_not_found')).toBe('play.error.user_not_found');
    expect(createErrorKey('own_game')).toBe('play.error.own_game');
    expect(createErrorKey('invalid_opponent')).toBe('play.error.opponent');
    expect(createErrorKey('unexpected')).toBe('play.error.create');
  });
});

describe('ritmos habituales', () => {
  it('cada uno se puede elegir y se manda tal cual', () => {
    CLOCK_PRESETS.forEach((preset, index) => {
      const result = buildCreateRequest(selectPreset(INITIAL_FORM, index));
      expect(result.ok && result.value.timeControl).toEqual({ kind: 'clock', ...preset });
    });
  });

  it('al pasar a personalizado los campos parten del ritmo elegido', () => {
    const index = CLOCK_PRESETS.findIndex((p) => clockLabel(p) === '5+3');
    const form = selectCustom(selectPreset(INITIAL_FORM, index));
    expect(form.preset).toBeNull();
    expect([form.base, form.increment]).toEqual(['5', '3']);
  });

  it('un índice inexistente no cambia nada', () => {
    expect(selectPreset(INITIAL_FORM, 999)).toBe(INITIAL_FORM);
  });
});

describe('ritmo personalizado', () => {
  it('acepta los bordes', () => {
    for (const [base, increment] of [['1', '0'], ['180', '30']] as const) {
      const result = buildCreateRequest(custom({ base, increment }));
      expect(result.ok && result.value.timeControl).toMatchObject({ baseMinutes: Number(base), incrementSeconds: Number(increment) });
    }
  });

  it('marca el campo inválido con su mensaje', () => {
    expect(buildCreateRequest(custom({ base: '0' }))).toEqual({ ok: false, errors: { base: 'play.error.base' } });
    expect(buildCreateRequest(custom({ base: '181' }))).toEqual({ ok: false, errors: { base: 'play.error.base' } });
    expect(buildCreateRequest(custom({ increment: '31' }))).toEqual({ ok: false, errors: { increment: 'play.error.increment' } });
    expect(buildCreateRequest(custom({ base: '', increment: '-1' }))).toEqual({
      ok: false,
      errors: { base: 'play.error.base', increment: 'play.error.increment' },
    });
  });

  it('rechaza decimales y notación científica', () => {
    for (const base of ['5.5', '1e1', 'abc', '5 min']) {
      expect(buildCreateRequest(custom({ base })).ok, base).toBe(false);
    }
    expect(selectedTimeControl(custom({ base: '5.5' }))).toBeNull();
  });

  it('los errores del personalizado no se muestran con un ritmo habitual elegido', () => {
    expect(buildCreateRequest({ ...INITIAL_FORM, base: 'xx' }).ok).toBe(true);
  });
});

describe('por correspondencia', () => {
  const byMail = (patch: Partial<PlayFormState> = {}): PlayFormState => ({ ...selectMode(INITIAL_FORM, 'correspondence'), ...patch });

  it('parte en 3 días por jugada, sin handicap', () => {
    expect(INITIAL_FORM.days).toBe('3');
    expect(buildCreateRequest(byMail())).toEqual({
      ok: true,
      value: { timeControl: { kind: 'correspondence', daysPerMove: 3 }, color: 'random', handicap: null, opponent: null, listed: false },
    });
  });

  it('cada atajo de días se manda tal cual', () => {
    for (const days of DAY_PRESETS) {
      const result = buildCreateRequest(selectDays(byMail(), days));
      expect(result.ok && result.value.timeControl).toEqual({ kind: 'correspondence', daysPerMove: days });
    }
  });

  it('acepta 1 y 14 y rechaza lo demás con su mensaje', () => {
    expect(buildCreateRequest(byMail({ days: '1' })).ok).toBe(true);
    expect(buildCreateRequest(byMail({ days: '14' })).ok).toBe(true);
    for (const days of ['0', '15', '1.5', '', 'x', '-2']) {
      expect(buildCreateRequest(byMail({ days })), days).toEqual({ ok: false, errors: { days: 'play.error.days' } });
    }
  });

  it('ignora el handicap y los campos del reloj aunque estén mal', () => {
    const result = buildCreateRequest(byMail({ handicap: true, percent: 'x', base: 'x', preset: null }));
    expect(result.ok && result.value.handicap).toBeNull();
  });

  it('con reloj los días no se validan', () => {
    expect(buildCreateRequest({ ...INITIAL_FORM, days: '99' }).ok).toBe(true);
  });

  it('se puede desafiar por nombre y publicar como con reloj', () => {
    const result = buildCreateRequest(byMail({ invite: 'user', opponent: 'beto' }));
    expect(result.ok && result.value.opponent).toBe('beto');
  });
});

describe('color y handicap', () => {
  it('manda el color elegido', () => {
    for (const color of ['white', 'black', 'random'] as const) {
      const result = buildCreateRequest({ ...INITIAL_FORM, color });
      expect(result.ok && result.value.color).toBe(color);
    }
  });

  it('apagado manda null aunque los campos tengan otros valores', () => {
    const result = buildCreateRequest({ ...INITIAL_FORM, percent: '50', elo: '100' });
    expect(result.ok && result.value.handicap).toBeNull();
  });

  it('encendido manda los valores por defecto o los editados', () => {
    const base = { ...INITIAL_FORM, handicap: true };
    const byDefault = buildCreateRequest(base);
    expect(byDefault.ok && byDefault.value.handicap).toEqual({ percentPerStep: 20, eloPerStep: 200 });
    const edited = buildCreateRequest({ ...base, percent: '35', elo: '150' });
    expect(edited.ok && edited.value.handicap).toEqual({ percentPerStep: 35, eloPerStep: 150 });
  });

  it('valida porcentaje (1 a 100 entero) y puntos (entero de 1 en adelante)', () => {
    const base = { ...INITIAL_FORM, handicap: true };
    expect(buildCreateRequest({ ...base, percent: '0' })).toEqual({ ok: false, errors: { percent: 'play.error.percent' } });
    expect(buildCreateRequest({ ...base, percent: '101' })).toEqual({ ok: false, errors: { percent: 'play.error.percent' } });
    expect(buildCreateRequest({ ...base, percent: '2.5' })).toEqual({ ok: false, errors: { percent: 'play.error.percent' } });
    expect(buildCreateRequest({ ...base, elo: '0' })).toEqual({ ok: false, errors: { elo: 'play.error.elo' } });
    expect(buildCreateRequest({ ...base, elo: '' })).toEqual({ ok: false, errors: { elo: 'play.error.elo' } });
    expect(buildCreateRequest({ ...base, percent: '100', elo: '1' }).ok).toBe(true);
  });
});
