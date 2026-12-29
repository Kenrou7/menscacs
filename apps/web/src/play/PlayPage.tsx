import { useState, type FormEvent } from 'react';
import { createGame } from '../game/api';
import { useI18n, type MessageKey } from '../i18n';
import { OpenGames } from '../lobby/OpenGames';
import { navigate } from '../router/navigation';
import { browserFetch } from '../session/api';
import { NamedUserGate } from '../session/NamedUserGate';
import { HandicapFields } from './HandicapFields';
import { TimePicker } from './TimePicker';
import { InviteFields } from './InviteFields';
import { INITIAL_FORM, buildCreateRequest, createErrorKey, type ColorChoice, type FormErrors, type PlayFormState } from './form';

const COLORS: readonly ColorChoice[] = ['random', 'white', 'black'];

function ColorPicker({ form, onChange }: { form: PlayFormState; onChange: (form: PlayFormState) => void }) {
  const { t } = useI18n();
  return (
    <fieldset>
      <legend>{t('play.color.title')}</legend>
      {COLORS.map((color) => (
        <label key={color} className="choice">
          <input
            type="radio"
            name="color"
            value={color}
            checked={form.color === color}
            onChange={() => onChange({ ...form, color })}
          />
          {t(`play.color.${color}`)}
        </label>
      ))}
    </fieldset>
  );
}

function PlayForm() {
  const { t } = useI18n();
  const [form, setForm] = useState<PlayFormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [failure, setFailure] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);

  function update(next: PlayFormState): void {
    setForm(next);
    // Los errores se corrigen al editar: se vuelve a validar recién al enviar.
    setErrors({});
    setFailure(null);
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const request = buildCreateRequest(form);
    if (!request.ok) return setErrors(request.errors);
    setBusy(true);
    const result = await createGame(browserFetch, request.value);
    setBusy(false);
    if (!result.ok) return setFailure(createErrorKey(result.error));
    navigate(`/challenge/${encodeURIComponent(result.value.id)}`);
  }

  return (
    <form className="card" onSubmit={(event) => void submit(event)} noValidate>
      <p className="lead">{t('play.intro')}</p>
      <TimePicker form={form} errors={errors} onChange={update} />
      <ColorPicker form={form} onChange={update} />
      {form.mode === 'clock' && <HandicapFields form={form} errors={errors} onChange={update} />}
      <InviteFields form={form} errors={errors} onChange={update} />
      {failure && (
        <p role="alert" className="error">
          {t(failure)}
        </p>
      )}
      <button type="submit" className="button" disabled={busy}>
        {busy ? t('play.creating') : t('play.submit')}
      </button>
    </form>
  );
}

/** `/play`: crear una partida, con reloj o por correspondencia, y obtener el link de invitación. */
export function PlayPage() {
  const { t } = useI18n();
  return (
    <>
      <h1>{t('page.play.title')}</h1>
      <NamedUserGate here="/play" needLogin="play.needLogin" needName="play.needName">
        <PlayForm />
      </NamedUserGate>
      <OpenGames />
    </>
  );
}
