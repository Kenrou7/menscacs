import { suggestedSwissRounds } from '@menscacs/core';
import { useState, type FormEvent } from 'react';
import { useI18n, type MessageKey } from '../i18n';
import { navigate } from '../router/navigation';
import { HandicapFields } from '../play/HandicapFields';
import { NumberField } from '../play/NumberField';
import { TimePicker } from '../play/TimePicker';
import { browserFetch } from '../session/api';
import { NamedUserGate } from '../session/NamedUserGate';
import { createTournament } from './api';
import { tournamentPath } from './display';
import {
  BREAK_OPTIONS,
  CYCLE_OPTIONS,
  INITIAL_TOURNAMENT_FORM,
  SUGGESTION_EXAMPLE_PLAYERS,
  buildCreateTournamentRequest,
  roundsRangeOf,
  selectSystem,
  tournamentErrorKey,
  type TournamentFormErrors,
  type TournamentFormState,
} from './form';
import { breakLabel, roundsLabel } from './labels';
import './tournament.css';

interface FieldsProps {
  form: TournamentFormState;
  errors: TournamentFormErrors;
  onChange: (form: TournamentFormState) => void;
}

function NameField({ form, errors, onChange }: FieldsProps) {
  const { t } = useI18n();
  const error = errors.name;
  return (
    <div className="field">
      <label htmlFor="tournament-name">{t('tournamentNew.name')}</label>
      <input
        id="tournament-name"
        type="text"
        maxLength={80}
        autoComplete="off"
        value={form.name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'tournament-name-error' : undefined}
        onChange={(event) => onChange({ ...form, name: event.target.value })}
      />
      {error && (
        <p id="tournament-name-error" role="alert" className="error">
          {t(error)}
        </p>
      )}
    </div>
  );
}

function SystemPicker({ form, onChange }: FieldsProps) {
  const { t } = useI18n();
  return (
    <fieldset>
      <legend>{t('tournamentNew.system.title')}</legend>
      {(['swiss', 'round-robin'] as const).map((system) => (
        <label key={system} className="choice">
          <input
            type="radio"
            name="system"
            value={system}
            checked={form.system === system}
            onChange={() => onChange(selectSystem(form, system))}
          />
          {t(`tournament.system.${system}`)}
        </label>
      ))}
      <p className="hint">{t(`tournamentNew.system.help.${form.system}`)}</p>
    </fieldset>
  );
}

/** Vueltas (1 o 2) en americano; cantidad de rondas, con la sugerencia, en suizo. */
function RoundsField({ form, errors, onChange }: FieldsProps) {
  const { t } = useI18n();
  if (form.system === 'round-robin') {
    return (
      <fieldset>
        <legend>{t('tournamentNew.cycles.title')}</legend>
        {CYCLE_OPTIONS.map((cycles) => (
          <label key={cycles} className="choice">
            <input
              type="radio"
              name="cycles"
              value={cycles}
              checked={form.rounds === String(cycles)}
              onChange={() => onChange({ ...form, rounds: String(cycles) })}
            />
            {roundsLabel('round-robin', cycles, t)}
          </label>
        ))}
        <p className="hint">{t('tournamentNew.cycles.help')}</p>
      </fieldset>
    );
  }
  const { min, max } = roundsRangeOf('swiss');
  return (
    <div>
      <NumberField
        label="tournamentNew.rounds"
        value={form.rounds}
        onChange={(rounds) => onChange({ ...form, rounds })}
        error={errors.rounds}
        min={min}
        max={max}
      />
      <p className="hint tournament-hint">
        {t('tournamentNew.rounds.hint', {
          count: suggestedSwissRounds(SUGGESTION_EXAMPLE_PLAYERS),
          players: SUGGESTION_EXAMPLE_PLAYERS,
        })}
      </p>
    </div>
  );
}

function BreakField({ form, onChange }: FieldsProps) {
  const { t } = useI18n();
  return (
    <div className="field">
      <label htmlFor="tournament-break">{t('tournamentNew.break')}</label>
      <select
        id="tournament-break"
        value={form.breakMinutes}
        onChange={(event) => onChange({ ...form, breakMinutes: event.target.value })}
      >
        {BREAK_OPTIONS.map((minutes) => (
          <option key={minutes} value={minutes}>
            {breakLabel(minutes, t)}
          </option>
        ))}
      </select>
    </div>
  );
}

function TournamentForm() {
  const { t } = useI18n();
  const [form, setForm] = useState<TournamentFormState>(INITIAL_TOURNAMENT_FORM);
  const [errors, setErrors] = useState<TournamentFormErrors>({});
  const [failure, setFailure] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);

  function update(next: TournamentFormState): void {
    setForm(next);
    // Los errores se corrigen al editar: se vuelve a validar recién al enviar.
    setErrors({});
    setFailure(null);
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const request = buildCreateTournamentRequest(form);
    if (!request.ok) return setErrors(request.errors);
    setBusy(true);
    const result = await createTournament(browserFetch, request.value);
    setBusy(false);
    if (!result.ok) return setFailure(tournamentErrorKey(result.error));
    navigate(tournamentPath(result.value.id));
  }

  const fields = { form, errors, onChange: update };
  return (
    <form className="card" onSubmit={(event) => void submit(event)} noValidate>
      <p className="lead">{t('tournamentNew.intro')}</p>
      <NameField {...fields} />
      <SystemPicker {...fields} />
      <RoundsField {...fields} />
      <TimePicker {...fields} allowCorrespondence={false} />
      <BreakField {...fields} />
      <HandicapFields {...fields} />
      {failure && (
        <p role="alert" className="error">
          {t(failure)}
        </p>
      )}
      <button type="submit" className="button" disabled={busy}>
        {busy ? t('tournamentNew.creating') : t('tournamentNew.submit')}
      </button>
    </form>
  );
}

/** `/tournaments/new`: crear un torneo; hace falta cuenta con nombre elegido. */
export function NewTournamentPage() {
  const { t } = useI18n();
  return (
    <>
      <h1>{t('page.tournamentNew.title')}</h1>
      <NamedUserGate here="/tournaments/new" needLogin="tournamentNew.needLogin" needName="tournamentNew.needName">
        <TournamentForm />
      </NamedUserGate>
    </>
  );
}
