import { gamePgn, type LiveGameView } from '@menscacs/core';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../i18n';

const NOTICE_MS = 3000;

interface PgnExportProps {
  view: LiveGameView;
}

/** Descarga un texto como archivo PGN. */
function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/x-chess-pgn' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Copiar, descargar y ver el PGN de la partida; se puede importar en otras plataformas. */
export function PgnExport({ view }: PgnExportProps) {
  const { t } = useI18n();
  const [notice, setNotice] = useState<'copied' | 'failed' | null>(null);
  const pgn = useMemo(
    () => gamePgn(view, { site: `${window.location.origin}/game/${encodeURIComponent(view.id)}` }),
    [view],
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(pgn);
      setNotice('copied');
    } catch {
      // Sin permiso o sin contexto seguro: queda el texto para copiar a mano.
      setNotice('failed');
    }
  }

  return (
    <section className="pgn-export" aria-labelledby="pgn-title">
      <h2 id="pgn-title">{t('analysis.pgn.title')}</h2>
      <div className="board-controls">
        <button type="button" className="button secondary" onClick={() => void copy()}>
          {t('analysis.pgn.copy')}
        </button>
        <button type="button" className="button secondary" onClick={() => download(`menscacs-${view.id}.pgn`, pgn)}>
          {t('analysis.pgn.download')}
        </button>
      </div>
      <p role="status" className={notice === 'failed' ? 'error' : 'hint'} data-testid="pgn-notice">
        {notice === 'copied' && t('analysis.pgn.copied')}
        {notice === 'failed' && t('analysis.pgn.copyFailed')}
      </p>
      <details>
        <summary>{t('analysis.pgn.show')}</summary>
        <textarea
          className="pgn-text"
          readOnly
          rows={10}
          value={pgn}
          aria-label={t('analysis.pgn.label')}
          data-testid="pgn-text"
          onFocus={(event) => event.currentTarget.select()}
        />
      </details>
    </section>
  );
}
