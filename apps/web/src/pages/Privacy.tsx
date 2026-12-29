import { Link } from '../components/Link';
import { useI18n, type MessageKey } from '../i18n';

interface Section {
  id: string;
  titleKey: MessageKey;
  itemKeys: MessageKey[];
}

const SECTIONS: Section[] = [
  {
    id: 'stored',
    titleKey: 'privacy.stored.title',
    itemKeys: [
      'privacy.stored.login',
      'privacy.stored.username',
      'privacy.stored.elo',
      'privacy.stored.prefs',
      'privacy.stored.games',
      'privacy.stored.analyses',
    ],
  },
  {
    id: 'cookies',
    titleKey: 'privacy.cookies.title',
    itemKeys: ['privacy.cookies.session', 'privacy.cookies.none', 'privacy.cookies.local'],
  },
  {
    id: 'sharing',
    titleKey: 'privacy.sharing.title',
    itemKeys: ['privacy.sharing.body'],
  },
  {
    id: 'delete',
    titleKey: 'privacy.delete.title',
    itemKeys: [
      'privacy.delete.how',
      'privacy.delete.removed',
      'privacy.delete.kept',
      'privacy.delete.name',
      'privacy.delete.irreversible',
    ],
  },
];

/** `/privacy`: qué se guarda, para qué y cómo borrar la cuenta. Es pública. */
export function Privacy() {
  const { t } = useI18n();
  return (
    <>
      <h1>{t('page.privacy.title')}</h1>
      <p className="lead">{t('privacy.intro')}</p>
      {SECTIONS.map((section) => (
        <section key={section.id} className="card" aria-labelledby={`privacy-${section.id}`}>
          <h2 id={`privacy-${section.id}`}>{t(section.titleKey)}</h2>
          <ul>
            {section.itemKeys.map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ul>
          {section.id === 'delete' && (
            <div className="actions">
              <Link to="/settings" className="button secondary">
                {t('privacy.delete.link')}
              </Link>
            </div>
          )}
        </section>
      ))}
    </>
  );
}
