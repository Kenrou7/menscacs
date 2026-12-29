import { useI18n } from '../i18n';
import type { ConnectionStatus } from './connection';

interface ConnectionBannerProps {
  status: ConnectionStatus;
  restored: boolean;
}

/** La región existe siempre para que los lectores de pantalla anuncien el cambio. */
export function ConnectionBanner({ status, restored }: ConnectionBannerProps) {
  const { t } = useI18n();
  return (
    <div role="status" data-testid="connection-status">
      {status === 'reconnecting' && <p className="error">{t('game.connection.lost')}</p>}
      {status !== 'reconnecting' && restored && <p className="notice">{t('game.connection.restored')}</p>}
    </div>
  );
}
