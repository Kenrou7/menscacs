import { useI18n } from '../i18n';
import { Link } from './Link';

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="footer">
      <Link to="/privacy">{t('footer.privacy')}</Link>
    </footer>
  );
}
