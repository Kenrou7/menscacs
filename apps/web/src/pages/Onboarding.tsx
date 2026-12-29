import { useState, type FormEvent, type ReactNode } from 'react';
import { TIME_CATEGORIES, type TimeCategory } from '@menscacs/core';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { navigate } from '../router/navigation';
import type { ApiError } from '../session/api';
import { buildUsernameRequest, errorMessageKey, type EloInputs } from '../session/form';
import { loginPath, nextFromSearch } from '../session/returnTo';
import { useSession } from '../session/useSession';

function Shell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      <h1>{t('page.onboarding.title')}</h1>
      {children}
    </>
  );
}

function OnboardingForm() {
  const { t } = useI18n();
  const { actions } = useSession();
  const [username, setUsername] = useState('');
  const [elo, setElo] = useState<EloInputs>({});
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const request = buildUsernameRequest(username, elo);
    if (!request.ok) return setError(request.error);
    setError(null);
    setBusy(true);
    const result = await actions.chooseUsername(request.value);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    navigate(nextFromSearch(window.location.search) ?? '/');
  }

  const setCategory = (category: TimeCategory, value: string): void => setElo({ ...elo, [category]: value });

  return (
    <form className="card" onSubmit={(event) => void submit(event)} noValidate>
      <p>{t('onboarding.intro')}</p>
      <div className="field">
        <label htmlFor="username">{t('onboarding.username')}</label>
        <input
          id="username"
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          aria-describedby="username-rule"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
        />
        <p id="username-rule" className="hint">
          {t('onboarding.rule')}
        </p>
      </div>
      <fieldset>
        <legend>{t('onboarding.elo.title')}</legend>
        <p className="hint">{t('onboarding.elo.help')}</p>
        {TIME_CATEGORIES.map((category) => (
          <div key={category} className="field">
            <label htmlFor={`elo-${category}`}>{t(`category.${category}`)}</label>
            <input
              id={`elo-${category}`}
              type="number"
              inputMode="numeric"
              min={100}
              max={3500}
              step={1}
              placeholder="1200"
              value={elo[category] ?? ''}
              onChange={(event) => setCategory(category, event.target.value)}
            />
          </div>
        ))}
      </fieldset>
      {error && <p role="alert" className="error">{t(errorMessageKey(error))}</p>}
      <button type="submit" className="button" disabled={busy}>
        {t('onboarding.submit')}
      </button>
    </form>
  );
}

export function Onboarding() {
  const { t } = useI18n();
  const session = useSession();

  if (session.status === 'loading') return <Shell><p>{t('session.loading')}</p></Shell>;
  if (session.status === 'error') return <Shell><p role="alert">{t('session.loadError')}</p></Shell>;
  const { user } = session.info;
  if (!user) {
    return (
      <Shell>
        <p>{t('onboarding.needLogin')}</p>
        <div className="actions">
          <Link to={loginPath(nextFromSearch(window.location.search))} className="button">
            {t('nav.login')}
          </Link>
        </div>
      </Shell>
    );
  }
  if (user.username) {
    return (
      <Shell>
        <p>{t('onboarding.already', { name: user.username })}</p>
      </Shell>
    );
  }
  return (
    <Shell>
      <OnboardingForm />
    </Shell>
  );
}
