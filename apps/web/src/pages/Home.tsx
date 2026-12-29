import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { CorrespondenceGames } from '../lobby/CorrespondenceGames';
import { LiveGames } from '../lobby/LiveGames';

export function Home() {
  const { t } = useI18n();
  return (
    <>
      <h1>{t('app.name')}</h1>
      <p className="lead">{t('home.welcome')}</p>
      <div className="actions">
        <Link to="/play" className="button">
          {t('nav.play')}
        </Link>
        <Link to="/tournaments" className="button secondary">
          {t('nav.tournaments')}
        </Link>
      </div>
      <CorrespondenceGames />
      <LiveGames />
    </>
  );
}
