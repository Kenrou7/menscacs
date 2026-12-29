import { useI18n } from '../i18n';
import { preferenceSync } from '../settings/preferences';
import { useSound } from './useSound';

/** Silencia o reactiva los sonidos desde la partida: es la misma preferencia que la de la configuración. */
export function SoundToggle() {
  const { t } = useI18n();
  const { enabled } = useSound();
  return (
    <button
      type="button"
      className="button secondary"
      aria-pressed={!enabled}
      data-testid="sound-toggle"
      // Con cuenta, `change` también la guarda en el servidor; si eso falla, el cambio local igual vale.
      onClick={() => void preferenceSync.change({ sound: !enabled })}
    >
      {t(enabled ? 'game.sound.mute' : 'game.sound.unmute')}
    </button>
  );
}
