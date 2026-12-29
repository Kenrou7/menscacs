import { useState } from 'react';
import { useI18n } from '../i18n';
import { navigate } from '../router/navigation';
import type { ApiError } from '../session/api';
import { errorMessageKey } from '../session/form';
import { useSession } from '../session/useSession';
import { ConfirmDialog } from './ConfirmDialog';
import { Link } from './Link';

/** Borrar la cuenta: pide confirmación, avisa que no se deshace y vuelve a la portada. */
export function DeleteAccountSection() {
  const { t } = useI18n();
  const { actions } = useSession();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function confirm(): Promise<void> {
    setAsking(false);
    setBusy(true);
    setError(null);
    const result = await actions.deleteAccount();
    setBusy(false);
    if (result.ok) navigate('/');
    else setError(result.error);
  }

  return (
    <section className="card" aria-labelledby="delete-account-title" data-testid="delete-account">
      <h2 id="delete-account-title">{t('settings.delete.title')}</h2>
      <p>{t('settings.delete.help')}</p>
      <p>
        <Link to="/privacy">{t('settings.delete.privacy')}</Link>
      </p>
      {error && (
        <p role="alert" className="error">
          {t(errorMessageKey(error))}
        </p>
      )}
      <div className="actions">
        <button type="button" className="button danger" disabled={busy} onClick={() => setAsking(true)}>
          {t('settings.delete.button')}
        </button>
      </div>
      <ConfirmDialog
        open={asking}
        title={t('settings.delete.confirmTitle')}
        body={t('settings.delete.confirmBody')}
        confirmLabel={t('settings.delete.confirm')}
        cancelLabel={t('settings.delete.cancel')}
        onConfirm={() => void confirm()}
        onCancel={() => setAsking(false)}
      />
    </section>
  );
}
