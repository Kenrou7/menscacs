import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from '../components/Link';
import { useI18n, type MessageKey } from '../i18n';
import { navigate } from '../router/navigation';
import { errorMessageKey } from '../session/form';
import type { ApiError } from '../session/api';
import { afterLoginPath, googleStartPath, nextFromSearch } from '../session/returnTo';
import { useSession } from '../session/useSession';

const LOGIN_ERRORS = ['state', 'denied', 'failed', 'rate_limited'] as const;

/** El motivo que dejó el callback de Google en `?error=`, si es uno conocido. */
function loginErrorKey(): MessageKey | null {
  const code = new URLSearchParams(window.location.search).get('error');
  const known = LOGIN_ERRORS.find((value) => value === code);
  return known ? (`login.error.${known}` satisfies MessageKey) : null;
}

function TestLogin() {
  const { t } = useI18n();
  const { actions } = useSession();
  const [name, setName] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    const result = await actions.testLogin(name.trim() || undefined);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    navigate(afterLoginPath(Boolean(result.value.user?.username), nextFromSearch(window.location.search)));
  }

  return (
    <section className="card" aria-labelledby="test-login-title">
      <h2 id="test-login-title">{t('login.test.title')}</h2>
      <p className="lead">{t('login.test.help')}</p>
      <form onSubmit={(event) => void submit(event)}>
        <div className="field">
          <label htmlFor="test-login-name">{t('login.test.name')}</label>
          <input
            id="test-login-name"
            type="text"
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        {error && <p role="alert" className="error">{t(errorMessageKey(error))}</p>}
        <button type="submit" className="button" disabled={busy}>
          {t('login.test.submit')}
        </button>
      </form>
    </section>
  );
}

export function Login() {
  const { t } = useI18n();
  const session = useSession();
  const errorKey = loginErrorKey();
  const next = nextFromSearch(window.location.search);

  if (session.status === 'loading') return <LoginShell><p>{t('session.loading')}</p></LoginShell>;
  if (session.status === 'error') return <LoginShell><p role="alert">{t('session.loadError')}</p></LoginShell>;

  const { user, googleEnabled, testLoginEnabled } = session.info;
  if (user) {
    return (
      <LoginShell>
        <p>{user.username ? t('login.already', { name: user.username }) : t('login.alreadyNoName')}</p>
        <div className="actions">
          <Link to={afterLoginPath(Boolean(user.username), next)} className="button">
            {user.username ? t('login.goHome') : t('nav.chooseName')}
          </Link>
        </div>
      </LoginShell>
    );
  }

  return (
    <LoginShell>
      {errorKey && <p role="alert" className="error">{t(errorKey)}</p>}
      <div className="actions">
        {googleEnabled ? (
          <a href={googleStartPath(next)} className="button">
            {t('login.google')}
          </a>
        ) : (
          <button type="button" className="button" disabled aria-describedby="google-disabled">
            {t('login.google')}
          </button>
        )}
      </div>
      {!googleEnabled && (
        <p id="google-disabled" className="lead">
          {t('login.googleDisabled')}
        </p>
      )}
      {testLoginEnabled && <TestLogin />}
    </LoginShell>
  );
}

function LoginShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      <h1>{t('page.login.title')}</h1>
      {children}
    </>
  );
}
