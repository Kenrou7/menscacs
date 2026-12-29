import { CLOCK_PRESETS, TIME_CONTROL_LIMITS, categoryOf } from '@menscacs/core';
import { useI18n } from '../i18n';
import { NumberField } from './NumberField';
import { clockLabel, selectCustom, selectPreset, type FormErrors, type PlayFormState } from './form';

interface TimePickerProps {
  form: PlayFormState;
  errors: FormErrors;
  onChange: (form: PlayFormState) => void;
}

/** Ritmos habituales a un toque y la opción personalizada. */
export function TimePicker({ form, errors, onChange }: TimePickerProps) {
  const { t } = useI18n();
  const { baseMinutes, incrementSeconds } = TIME_CONTROL_LIMITS;
  return (
    <fieldset>
      <legend>{t('play.time.title')}</legend>
      <div className="chips">
        {CLOCK_PRESETS.map((preset, index) => (
          <button
            key={clockLabel(preset)}
            type="button"
            className="chip"
            aria-pressed={form.preset === index}
            onClick={() => onChange(selectPreset(form, index))}
          >
            <strong>{clockLabel(preset)}</strong>
            <span className="chip-category">{t(`category.${categoryOf({ kind: 'clock', ...preset })}`)}</span>
          </button>
        ))}
        <button
          type="button"
          className="chip"
          aria-pressed={form.preset === null}
          onClick={() => onChange(selectCustom(form))}
        >
          <strong>{t('play.time.custom')}</strong>
        </button>
      </div>
      {form.preset === null && (
        <div className="field-pair">
          <NumberField
            label="play.time.base"
            value={form.base}
            onChange={(base) => onChange({ ...form, base })}
            error={errors.base}
            min={baseMinutes.min}
            max={baseMinutes.max}
          />
          <NumberField
            label="play.time.increment"
            value={form.increment}
            onChange={(increment) => onChange({ ...form, increment })}
            error={errors.increment}
            min={incrementSeconds.min}
            max={incrementSeconds.max}
          />
        </div>
      )}
    </fieldset>
  );
}
