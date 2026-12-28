import { useI18n, type MessageKey } from '../i18n';

/** Página en construcción: solo muestra su título y un aviso. */
export function Placeholder({ titleKey }: { titleKey: MessageKey }) {
  const { t } = useI18n();
  return (
    <>
      <h1>{t(titleKey)}</h1>
      <p className="lead">{t('page.soon')}</p>
    </>
  );
}
