import type { ReactNode } from 'react';
import { DeleteAccountSection } from '../components/DeleteAccountSection';
import { EloSection } from '../components/EloSection';
import { Link } from '../components/Link';
import { PreferencesSection } from '../components/PreferencesSection';
import { useI18n } from '../i18n';
import { useSession } from '../session/useSession';

/** El Elo solo se carga con cuenta; el resto de la pantalla anda siempre. */
function AccountSection() {
  const { t } = useI18n();
  const session = useSession();

  let content: ReactNode;
  if (session.status === 'loading') {
    content = <p>{t('session.loading')}</p>;
  } else if (session.status === 'error') {
    content = <p role="alert">{t('session.loadError')}</p>;
  } else if (!session.info.user) {
    content = (
      <>
        <p>{t('settings.local.note')}</p>
        <p>{t('settings.local.login')}</p>
        <div className="actions">
          <Link to="/login" className="button">
            {t('nav.login')}
          </Link>
        </div>
      </>
    );
  } else if (!session.info.user.username) {
    content = (
      <>
        <p>{t('settings.elo.needName')}</p>
        <div className="actions">
          <Link to="/onboarding" className="button">
            {t('settings.elo.chooseName')}
          </Link>
        </div>
      </>
    );
  } else {
    return (
      <>
        <p>{t('settings.synced.note')}</p>
        <EloSection declared={session.info.user.declaredElo} />
        <DeleteAccountSection />
      </>
    );
  }
  return <section className="card">{content}</section>;
}

export function Settings() {
  const { t } = useI18n();
  return (
    <>
      <h1>{t('page.settings.title')}</h1>
      <PreferencesSection />
      <AccountSection />
    </>
  );
}
