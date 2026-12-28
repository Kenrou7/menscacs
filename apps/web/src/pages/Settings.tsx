import { LOCALES, useI18n, type MessageKey } from '../i18n';
import { THEME_PREFERENCES } from '../theme/theme';
import { useTheme } from '../theme/useTheme';

export function Settings() {
  const { t, locale, setLocale } = useI18n();
  const { preference, setPreference } = useTheme();

  return (
    <>
      <h1>{t('page.settings.title')}</h1>
      <section className="card" aria-labelledby="appearance-title">
        <h2 id="appearance-title">{t('settings.appearance')}</h2>
        <fieldset>
          <legend>{t('settings.theme')}</legend>
          {THEME_PREFERENCES.map((value) => (
            <label key={value} className="choice">
              <input
                type="radio"
                name="theme"
                value={value}
                checked={preference === value}
                onChange={() => setPreference(value)}
              />
              {t(`settings.theme.${value}` satisfies MessageKey)}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>{t('settings.language')}</legend>
          {LOCALES.map((value) => (
            <label key={value} className="choice">
              <input
                type="radio"
                name="language"
                value={value}
                checked={locale === value}
                onChange={() => setLocale(value)}
              />
              {t(`settings.language.${value}` satisfies MessageKey)}
            </label>
          ))}
        </fieldset>
      </section>
    </>
  );
}
