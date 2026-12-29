import type { ReactNode } from 'react';
import { Link } from '../components/Link';
import { useI18n, type MessageKey } from '../i18n';
import { loginPath, onboardingPath } from './returnTo';
import { useSession } from './useSession';

function Notice({ text, to, action }: { text: MessageKey; to: string; action: MessageKey }) {
  const { t } = useI18n();
  return (
    <>
      <p>{t(text)}</p>
      <div className="actions">
        <Link to={to} className="button">
          {t(action)}
        </Link>
      </div>
    </>
  );
}

interface NamedUserGateProps {
  /** La ruta a la que se vuelve después de ingresar o elegir nombre. */
  here: string;
  needLogin: MessageKey;
  needName: MessageKey;
  children: ReactNode;
}

/** Muestra el contenido solo con sesión y nombre elegido; si no, el aviso que lleva a ingresar o elegir nombre. */
export function NamedUserGate({ here, needLogin, needName, children }: NamedUserGateProps) {
  const { t } = useI18n();
  const session = useSession();
  if (session.status === 'loading') return <p role="status">{t('session.loading')}</p>;
  if (session.status === 'error') return <p role="alert">{t('session.loadError')}</p>;
  if (!session.info.user) return <Notice text={needLogin} to={loginPath(here)} action="nav.login" />;
  if (!session.info.user.username) return <Notice text={needName} to={onboardingPath(here)} action="nav.chooseName" />;
  return <>{children}</>;
}
