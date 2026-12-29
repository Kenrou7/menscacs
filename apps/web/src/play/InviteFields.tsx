import { useId } from 'react';
import { useI18n, type MessageKey } from '../i18n';
import type { FormErrors, InviteChoice, PlayFormState } from './form';

const CHOICES: readonly { value: InviteChoice; label: MessageKey }[] = [
  { value: 'link', label: 'play.invite.link' },
  { value: 'listed', label: 'play.invite.listed' },
  { value: 'user', label: 'play.invite.user' },
];

interface InviteFieldsProps {
  form: PlayFormState;
  errors: FormErrors;
  onChange: (form: PlayFormState) => void;
}

/** Cómo se invita: link, partidas abiertas o desafío a un usuario por nombre. */
export function InviteFields({ form, errors, onChange }: InviteFieldsProps) {
  const { t } = useI18n();
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <fieldset>
      <legend>{t('play.invite.title')}</legend>
      {CHOICES.map(({ value, label }) => (
        <label key={value} className="choice">
          <input
            type="radio"
            name="invite"
            value={value}
            checked={form.invite === value}
            onChange={() => onChange({ ...form, invite: value })}
          />
          {t(label)}
        </label>
      ))}
      {form.invite === 'user' && (
        <div className="field">
          <label htmlFor={id}>{t('play.opponent.label')}</label>
          <input
            id={id}
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={form.opponent}
            aria-invalid={errors.opponent ? true : undefined}
            aria-describedby={errors.opponent ? errorId : undefined}
            onChange={(event) => onChange({ ...form, opponent: event.target.value })}
          />
          {errors.opponent && (
            <p id={errorId} role="alert" className="error">
              {t(errors.opponent)}
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}
