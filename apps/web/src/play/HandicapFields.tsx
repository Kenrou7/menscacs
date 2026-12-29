import { useId } from 'react';
import { useI18n } from '../i18n';
import { NumberField } from './NumberField';
import type { FormErrors, HandicapFormFields } from './form';

interface HandicapFieldsProps<T extends HandicapFormFields> {
  form: T;
  errors: FormErrors;
  onChange: (form: T) => void;
}

/** Handicap de tiempo: apagado por defecto; al activarlo se proponen 20% cada 200 puntos, editables. */
export function HandicapFields<T extends HandicapFormFields>({ form, errors, onChange }: HandicapFieldsProps<T>) {
  const { t } = useI18n();
  const helpId = useId();
  return (
    <div className="field">
      <label className="choice">
        <input
          type="checkbox"
          checked={form.handicap}
          aria-describedby={helpId}
          onChange={(event) => onChange({ ...form, handicap: event.target.checked })}
        />
        {t('play.handicap.toggle')}
      </label>
      <p id={helpId} className="hint">
        {t('play.handicap.help')}
      </p>
      {form.handicap && (
        <div className="field-pair">
          <NumberField
            label="play.handicap.percent"
            value={form.percent}
            onChange={(percent) => onChange({ ...form, percent })}
            error={errors.percent}
            min={1}
            max={100}
          />
          <NumberField
            label="play.handicap.elo"
            value={form.elo}
            onChange={(elo) => onChange({ ...form, elo })}
            error={errors.elo}
            min={1}
          />
        </div>
      )}
    </div>
  );
}
