import { useState, type FormEvent } from 'react';
import { TIME_CATEGORIES, type DeclaredElo, type SettingsRequest, type TimeCategory } from '@menscacs/core';
import { useI18n } from '../i18n';
import type { ApiError } from '../session/api';
import { errorMessageKey, type EloInputs } from '../session/form';
import { useSession } from '../session/useSession';
import { buildEloChanges, eloInputsFrom, hasEloChanges } from '../settings/form';

type Notice = { kind: 'saved' } | { kind: 'nothing' } | { kind: 'error'; error: ApiError } | null;

/** Elo declarado por categoría: guarda solo lo que cambió y permite borrar lo cargado (vuelve a 1200). */
export function EloSection({ declared }: { declared: DeclaredElo }) {
  const { t } = useI18n();
  const { actions } = useSession();
  const [inputs, setInputs] = useState<EloInputs>(() => eloInputsFrom(declared));
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);

  /** Manda el pedido; si sale bien, los campos vuelven a mostrar lo que quedó guardado. */
  async function send(request: SettingsRequest, afterSave: (saved: DeclaredElo) => EloInputs): Promise<void> {
    setBusy(true);
    const result = await actions.saveSettings(request);
    setBusy(false);
    if (!result.ok) return setNotice({ kind: 'error', error: result.error });
    setInputs(afterSave(result.value.user?.declaredElo ?? {}));
    setNotice({ kind: 'saved' });
  }

  async function save(event: FormEvent): Promise<void> {
    event.preventDefault();
    const request = buildEloChanges(declared, inputs);
    if (!request.ok) return setNotice({ kind: 'error', error: request.error });
    if (!hasEloChanges(request.value)) return setNotice({ kind: 'nothing' });
    await send(request.value, eloInputsFrom);
  }

  async function clear(category: TimeCategory): Promise<void> {
    // Solo borra esa categoría; lo que se esté editando en las otras queda como está.
    await send({ elo: { [category]: null } }, () => ({ ...inputs, [category]: '' }));
  }

  return (
    <section className="card" aria-labelledby="elo-title">
      <h2 id="elo-title">{t('settings.elo.title')}</h2>
      <p className="hint">{t('settings.elo.help')}</p>
      <form onSubmit={(event) => void save(event)} noValidate>
        {TIME_CATEGORIES.map((category) => (
          <div key={category} className="field">
            <label htmlFor={`elo-${category}`}>{t(`category.${category}`)}</label>
            <div className="field-row">
              <input
                id={`elo-${category}`}
                type="number"
                inputMode="numeric"
                min={100}
                max={3500}
                step={1}
                placeholder="1200"
                value={inputs[category] ?? ''}
                onChange={(event) => setInputs({ ...inputs, [category]: event.target.value })}
              />
              {declared[category] !== undefined && (
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  aria-label={t('settings.elo.clearAria', { category: t(`category.${category}`) })}
                  onClick={() => void clear(category)}
                >
                  {t('settings.elo.clear')}
                </button>
              )}
            </div>
          </div>
        ))}
        {notice?.kind === 'error' && (
          <p role="alert" className="error">
            {t(errorMessageKey(notice.error))}
          </p>
        )}
        <p role="status">{notice?.kind === 'saved' ? t('settings.elo.saved') : notice?.kind === 'nothing' ? t('settings.elo.nothing') : ''}</p>
        <button type="submit" className="button" disabled={busy}>
          {t('settings.elo.save')}
        </button>
      </form>
    </section>
  );
}
