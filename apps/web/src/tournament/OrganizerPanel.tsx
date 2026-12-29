import type { TournamentView } from '@menscacs/core';
import { useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useI18n } from '../i18n';
import { NumberField } from '../play/NumberField';
import { wholeNumber } from '../play/form';
import { swissAdvice, type TournamentActions } from './display';
import { roundsRangeOf } from './form';
import type { ActionRunner } from './useTournament';

/** En suizo: la cantidad de rondas, con la sugerencia para los inscriptos de ahora. */
function RoundsEditor({ tournament, runner }: { tournament: TournamentView; runner: ActionRunner }) {
  const { t } = useI18n();
  const [value, setValue] = useState(String(tournament.rounds));
  const { min, max } = roundsRangeOf('swiss');
  const advice = swissAdvice(tournament.players.length);
  const rounds = wholeNumber(value);
  const valid = rounds !== null && rounds >= min && rounds <= max;

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (valid) void runner.run('rounds', { rounds });
  }

  return (
    <form onSubmit={submit} noValidate>
      <NumberField
        label="tournament.rounds.label"
        value={value}
        onChange={setValue}
        error={valid ? undefined : 'tournamentNew.error.rounds'}
        min={min}
        max={max}
      />
      <p className="hint tournament-hint" data-testid="rounds-suggestion">
        {t('tournament.rounds.suggestion', {
          players: tournament.players.length,
          suggested: advice.suggested,
          max: advice.max,
        })}
      </p>
      <button type="submit" className="button secondary" disabled={runner.busy || !valid || rounds === tournament.rounds}>
        {t('tournament.rounds.save')}
      </button>
    </form>
  );
}

interface OrganizerPanelProps {
  tournament: TournamentView;
  actions: TournamentActions;
  runner: ActionRunner;
}

/** Controles solo para el organizador; el servidor vuelve a verificar cada acción. */
export function OrganizerPanel({ tournament, actions, runner }: OrganizerPanelProps) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const { busy } = runner;
  return (
    <section className="card" aria-labelledby="tournament-organizer-title" data-testid="organizer-panel">
      <h2 id="tournament-organizer-title">{t('tournament.organizer.title')}</h2>
      {actions.canEditRounds && <RoundsEditor key={tournament.rounds} tournament={tournament} runner={runner} />}
      <div className="actions">
        {actions.canClose && (
          <button type="button" className="button secondary" disabled={busy} onClick={() => void runner.run('close')}>
            {t('tournament.close')}
          </button>
        )}
        {actions.canOpen && (
          <button type="button" className="button secondary" disabled={busy} onClick={() => void runner.run('open')}>
            {t('tournament.open')}
          </button>
        )}
        {actions.canStart && (
          <button type="button" className="button" disabled={busy || actions.startBlocked} onClick={() => setConfirming(true)}>
            {t('tournament.start')}
          </button>
        )}
      </div>
      {actions.startBlocked && <p className="hint tournament-hint">{t('tournament.start.needPlayers')}</p>}
      <ConfirmDialog
        open={confirming}
        title={t('tournament.start.confirmTitle')}
        body={t('tournament.start.confirmBody', { count: tournament.players.length })}
        confirmLabel={t('tournament.start.confirm')}
        cancelLabel={t('tournament.cancel')}
        onConfirm={() => {
          setConfirming(false);
          void runner.run('start');
        }}
        onCancel={() => setConfirming(false)}
      />
    </section>
  );
}
