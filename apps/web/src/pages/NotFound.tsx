import { Link } from '../components/Link';
import { useI18n } from '../i18n';

export function NotFound() {
  const { t } = useI18n();
  return (
    <>
      <h1>{t('page.notFound.title')}</h1>
      <p className="lead">{t('page.notFound.text')}</p>
      <div className="actions">
        <Link to="/" className="button">
          {t('page.notFound.home')}
        </Link>
      </div>
    </>
  );
}
