import { CLOCK_PRESETS, TIME_CONTROL_LIMITS, categoryOf } from '@menscacs/core';
import { useI18n, type MessageKey } from '../i18n';
import { NumberField } from './NumberField';
import {
  DAY_PRESETS,
  selectCustom,
  selectDays,
  selectMode,
  selectPreset,
  type FormErrors,
  type PlayMode,
  type RhythmFields,
} from './form';
import { clockLabel, rhythmLabel } from './rhythm';

interface TimePickerProps<T extends RhythmFields> {
  form: T;
  errors: FormErrors;
  onChange: (form: T) => void;
  /** Los torneos son siempre con reloj: con `false` no se ofrece la correspondencia. */
  allowCorrespondence?: boolean;
}

const MODES: readonly { value: PlayMode; label: MessageKey }[] = [
  { value: 'clock', label: 'play.mode.clock' },
  { value: 'correspondence', label: 'play.mode.correspondence' },
];

function ModePicker<T extends RhythmFields>({ form, onChange }: TimePickerProps<T>) {
  const { t } = useI18n();
  return (
    <div className="chips" role="group" aria-label={t('play.mode.title')}>
      {MODES.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          className="chip"
          aria-pressed={form.mode === value}
          onClick={() => onChange(selectMode(form, value))}
        >
          <strong>{t(label)}</strong>
        </button>
      ))}
    </div>
  );
}

/** Días por jugada por correspondencia: atajos a un toque y un campo para cualquier valor de 1 a 14. */
function DaysPicker<T extends RhythmFields>({ form, errors, onChange }: TimePickerProps<T>) {
  const { t } = useI18n();
  const { min, max } = TIME_CONTROL_LIMITS.daysPerMove;
  return (
    <>
      <div className="chips">
        {DAY_PRESETS.map((days) => (
          <button
            key={days}
            type="button"
            className="chip"
            aria-pressed={form.days === String(days)}
            onClick={() => onChange(selectDays(form, days))}
          >
            <strong>{rhythmLabel({ kind: 'correspondence', daysPerMove: days }, t)}</strong>
          </button>
        ))}
      </div>
      <NumberField
        label="play.time.days"
        value={form.days}
        onChange={(days) => onChange({ ...form, days })}
        error={errors.days}
        min={min}
        max={max}
      />
    </>
  );
}

/** Ritmos habituales con reloj y la opción personalizada. */
function ClockPicker<T extends RhythmFields>({ form, errors, onChange }: TimePickerProps<T>) {
  const { t } = useI18n();
  const { baseMinutes, incrementSeconds } = TIME_CONTROL_LIMITS;
  return (
    <>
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
    </>
  );
}

/** Con reloj o por correspondencia, y el ritmo de cada modo. */
export function TimePicker<T extends RhythmFields>({ allowCorrespondence = true, ...props }: TimePickerProps<T>) {
  const { t } = useI18n();
  return (
    <fieldset>
      <legend>{t('play.time.title')}</legend>
      {allowCorrespondence && <ModePicker {...props} />}
      {props.form.mode === 'clock' || !allowCorrespondence ? <ClockPicker {...props} /> : <DaysPicker {...props} />}
    </fieldset>
  );
}
