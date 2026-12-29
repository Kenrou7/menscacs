import { useId } from 'react';
import { useI18n, type MessageKey } from '../i18n';

interface NumberFieldProps {
  label: MessageKey;
  value: string;
  onChange: (value: string) => void;
  error?: MessageKey;
  min: number;
  max?: number;
}

/** Campo numérico entero con su mensaje de error asociado (para lectores de pantalla también). */
export function NumberField({ label, value, onChange, error, min, max }: NumberFieldProps) {
  const { t } = useI18n();
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="field">
      <label htmlFor={id}>{t(label)}</label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && (
        <p id={errorId} role="alert" className="error">
          {t(error)}
        </p>
      )}
    </div>
  );
}
