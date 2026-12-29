import { Link } from '../components/Link';
import { useI18n, type MessageKey } from '../i18n';
import { loginPath } from '../session/returnTo';
import type { AnalysisSaveStatus } from './useAnalysisSave';

/**
 * Dónde queda el análisis: en la cuenta, solo en esta página (sin cuenta), sin poder guardarse
 * (falló traerlo) o sin guardarse porque la partida sigue en curso.
 */
export type StorageMode = 'account' | 'memory' | 'unavailable' | 'ongoing';

const TEXTS: Record<AnalysisSaveStatus, MessageKey | null> = {
  idle: null,
  pending: 'analysis.save.pending',
  saving: 'analysis.save.saving',
  saved: 'analysis.save.saved',
  error: 'analysis.save.error',
  tooLarge: 'analysis.save.tooLarge',
};

interface SaveStatusProps {
  gameId: string;
  mode: StorageMode;
  status: AnalysisSaveStatus;
}

/** Estado del guardado: avisa sin interrumpir, salvo cuando algo no se está guardando. */
export function SaveStatus({ gameId, mode, status }: SaveStatusProps) {
  const { t } = useI18n();
  if (mode === 'memory') {
    return (
      <p className="hint" data-testid="analysis-save-anonymous">
        {t('analysis.save.anonymous')}{' '}
        <Link to={loginPath(`/game/${encodeURIComponent(gameId)}/analysis`)}>{t('analysis.save.login')}</Link>
      </p>
    );
  }
  if (mode === 'ongoing') {
    return (
      <p className="hint" data-testid="analysis-save-ongoing">
        {t('analysis.save.ongoing')}
      </p>
    );
  }
  if (mode === 'unavailable') {
    return (
      <p className="error" role="alert" data-testid="analysis-save-status">
        {t('analysis.save.loadFailed')}
      </p>
    );
  }
  const key = TEXTS[status];
  const problem = status === 'error' || status === 'tooLarge';
  return (
    <p
      className={problem ? 'error' : 'hint'}
      data-testid="analysis-save-status"
      data-status={status}
      {...(problem ? { role: 'alert' } : { 'aria-live': 'polite' as const })}
    >
      {key ? t(key) : ''}
    </p>
  );
}
