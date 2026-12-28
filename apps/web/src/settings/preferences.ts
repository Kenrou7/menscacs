import { setLocale } from '../i18n';
import { sessionStore } from '../session/store';
import { setSoundEnabled } from '../sound/preference';
import { setThemePreference } from '../theme/useTheme';
import { createPreferenceSync } from './sync';

/** La única sincronización de la app: se conecta al arrancar (main.tsx) y la usa la configuración. */
export const preferenceSync = createPreferenceSync(sessionStore, {
  theme: setThemePreference,
  locale: setLocale,
  sound: setSoundEnabled,
});
