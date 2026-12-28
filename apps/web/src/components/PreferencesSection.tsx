import { useState } from 'react';
import type { StoredPreferences } from '@menscacs/core';
import { LOCALES, useI18n, type MessageKey } from '../i18n';
import { preferenceSync } from '../settings/preferences';
import { useSound } from '../sound/useSound';
import { THEME_PREFERENCES } from '../theme/theme';
import { useTheme } from '../theme/useTheme';

/** Tema, idioma y sonido: se aplican al instante y, con cuenta, también se guardan en el servidor. */
export function PreferencesSection() {
  const { t, locale } = useI18n();
  const { preference } = useTheme();
  const { enabled } = useSound();
  const [failed, setFailed] = useState(false);

  async function change(next: StoredPreferences): Promise<void> {
    const result = await preferenceSync.change(next);
    setFailed(result.error !== undefined);
  }

  return (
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
              onChange={() => void change({ theme: value })}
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
              onChange={() => void change({ locale: value })}
            />
            {t(`settings.language.${value}` satisfies MessageKey)}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>{t('settings.sound.title')}</legend>
        <label className="choice">
          <input
            type="checkbox"
            name="sound"
            checked={enabled}
            aria-describedby="sound-help"
            onChange={(event) => void change({ sound: event.target.checked })}
          />
          {t('settings.sound.enabled')}
        </label>
        <p id="sound-help" className="hint">
          {t('settings.sound.help')}
        </p>
      </fieldset>
      {failed && (
        <p role="alert" className="error">
          {t('settings.prefs.error')}
        </p>
      )}
    </section>
  );
}
