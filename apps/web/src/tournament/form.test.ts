import { describe, expect, it } from 'vitest';
import { selectCustom } from '../play/form';
import {
  BREAK_OPTIONS,
  CYCLE_OPTIONS,
  INITIAL_TOURNAMENT_FORM,
  buildCreateTournamentRequest,
  defaultRounds,
  selectSystem,
  tournamentErrorKey,
  type TournamentFormState,
} from './form';

const named = (patch: Partial<TournamentFormState> = {}): TournamentFormState => ({
  ...INITIAL_TOURNAMENT_FORM,
  name: 'Copa de verano',
  ...patch,
});

describe('estado inicial', () => {
  it('parte en suizo con la sugerencia para 8 jugadores, 5+0 y 1 minuto de descanso', () => {
    expect(INITIAL_TOURNAMENT_FORM).toMatchObject({ system: 'swiss', rounds: '3', mode: 'clock', breakMinutes: '1', handicap: false });
    expect(defaultRounds('swiss')).toBe(3);
    expect(defaultRounds('round-robin')).toBe(1);
  });

  it('ofrece descansos de 0 a 5 y una o dos vueltas', () => {
    expect(BREAK_OPTIONS).toEqual([0, 1, 2, 3, 4, 5]);
    expect(CYCLE_OPTIONS).toEqual([1, 2]);
  });
});

describe('selectSystem', () => {
  it('al cambiar de sistema las rondas vuelven al valor de ese sistema', () => {
    const robin = selectSystem(named({ rounds: '7' }), 'round-robin');
    expect(robin).toMatchObject({ system: 'round-robin', rounds: '1' });
    expect(selectSystem(robin, 'swiss')).toMatchObject({ system: 'swiss', rounds: '3' });
  });

  it('elegir el mismo sistema no pisa lo escrito', () => {
    const form = named({ rounds: '7' });
    expect(selectSystem(form, 'swiss')).toBe(form);
  });
});

describe('buildCreateTournamentRequest', () => {
  it('arma el pedido con el nombre recortado', () => {
    expect(buildCreateTournamentRequest(named({ name: '  Copa de verano ' }))).toEqual({
      ok: true,
      value: {
        name: 'Copa de verano',
        system: 'swiss',
        rounds: 3,
        timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
        breakMinutes: 1,
        handicap: null,
      },
    });
  });

  it('usa el ritmo personalizado y el handicap tildado', () => {
    const form = selectCustom(named({ base: '12', increment: '4', handicap: true, percent: '10', elo: '150' }));
    expect(buildCreateTournamentRequest(form)).toMatchObject({
      ok: true,
      value: {
        timeControl: { kind: 'clock', baseMinutes: 12, incrementSeconds: 4 },
        handicap: { percentPerStep: 10, eloPerStep: 150 },
      },
    });
  });

  it('en americano las rondas son vueltas: 1 o 2', () => {
    const robin = named({ system: 'round-robin', rounds: '2', breakMinutes: '0' });
    expect(buildCreateTournamentRequest(robin)).toMatchObject({ ok: true, value: { system: 'round-robin', rounds: 2, breakMinutes: 0 } });
    expect(buildCreateTournamentRequest({ ...robin, rounds: '3' })).toEqual({
      ok: false,
      errors: { rounds: 'tournamentNew.error.rounds' },
    });
  });

  it('marca el nombre y las rondas inválidos', () => {
    expect(buildCreateTournamentRequest(named({ name: ' ab ' }))).toEqual({ ok: false, errors: { name: 'tournamentNew.error.name' } });
    expect(buildCreateTournamentRequest(named({ name: 'a'.repeat(61) }))).toMatchObject({ ok: false });
    for (const rounds of ['0', '21', '2.5', '', 'x']) {
      expect(buildCreateTournamentRequest(named({ rounds })), rounds).toEqual({
        ok: false,
        errors: { rounds: 'tournamentNew.error.rounds' },
      });
    }
    expect(buildCreateTournamentRequest(named({ rounds: '20' })).ok).toBe(true);
  });

  it('marca el ritmo y el handicap inválidos junto con lo demás', () => {
    const form = named({ ...selectCustom(INITIAL_TOURNAMENT_FORM), name: '', base: '0', handicap: true, percent: '0' });
    expect(buildCreateTournamentRequest(form)).toEqual({
      ok: false,
      errors: { name: 'tournamentNew.error.name', base: 'play.error.base', percent: 'play.error.percent' },
    });
  });

  it('un descanso fuera de rango no pasa el control del servidor', () => {
    expect(buildCreateTournamentRequest(named({ breakMinutes: '6' })).ok).toBe(false);
  });
});

describe('tournamentErrorKey', () => {
  it('cada error de la API tiene su mensaje', () => {
    expect(tournamentErrorKey('registration_closed')).toBe('tournament.error.registration_closed');
    expect(tournamentErrorKey('unexpected')).toBe('tournament.error.unexpected');
  });
});
