import type { MatchResult, TournamentLiveGame, TournamentLiveRound } from '@menscacs/core';
import { useState } from 'react';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { displayName } from '../i18n/displayName';
import { CORRECTION_CHOICES } from './crossDisplay';
import { resultKey, resultLabel } from './liveDisplay';
import type { ActionRunner } from './useTournament';

/** El organizador elige el resultado nuevo de una partida terminada; el servidor anota quién y cuándo. */
function CorrectForm({ game, runner, onDone }: { game: TournamentLiveGame; runner: ActionRunner; onDone: () => void }) {
  const { t } = useI18n();
  const [choice, setChoice] = useState<MatchResult>(game.result ?? 'draw');
  const id = `correct-${game.gameId}`;

  async function save(): Promise<void> {
    if (await runner.run('correct', { gameId: game.gameId, result: choice })) onDone();
  }

  return (
    <div className="tournament-correct" data-testid="correct-form">
      <label htmlFor={id}>{t('tournament.correct.label')}</label>
      <select id={id} value={choice} onChange={(event) => setChoice(event.target.value as MatchResult)} data-testid="correct-select">
        {CORRECTION_CHOICES.map((result) => (
          <option key={result} value={result}>
            {resultLabel(result)} · {t(resultKey(result))}
          </option>
        ))}
      </select>
      <button type="button" className="button" disabled={runner.busy} onClick={() => void save()} data-testid="correct-save">
        {t('tournament.correct.save')}
      </button>
      <button type="button" className="button secondary" disabled={runner.busy} onClick={onDone}>
        {t('tournament.correct.cancel')}
      </button>
    </div>
  );
}

interface GameItemProps {
  game: TournamentLiveGame;
  /** Con el runner solo si quien mira es el organizador. */
  runner: ActionRunner | null;
}

function GameItem({ game, runner }: GameItemProps) {
  const { t } = useI18n();
  const [correcting, setCorrecting] = useState(false);
  const label = resultLabel(game.result);
  const white = displayName(game.white, t);
  const black = displayName(game.black, t);
  return (
    <li className="tournament-game" data-testid="tournament-game">
      <Link
        to={`/game/${encodeURIComponent(game.gameId)}`}
        aria-label={t('tournament.live.game.aria', { white, black })}
      >
        {white} – {black}
      </Link>
      {/* El resultado va en símbolos y con palabras: no depende solo del color ni de la notación. */}
      {label !== null && game.result !== null ? (
        <span className="tournament-outcome">
          <strong className="tournament-result" title={t(resultKey(game.result))} aria-label={t(resultKey(game.result))}>
            {label}
          </strong>
          {game.corrected && (
            <span className="hint" data-testid="game-corrected">
              {t('tournament.correct.corrected')}
            </span>
          )}
          {runner && !correcting && (
            <button
              type="button"
              className="button secondary tournament-correct-button"
              aria-label={t('tournament.correct.button.aria', { white, black })}
              onClick={() => setCorrecting(true)}
              data-testid="correct-open"
            >
              {t('tournament.correct.button')}
            </button>
          )}
        </span>
      ) : (
        <span className="hint">{t('tournament.live.game.inProgress')}</span>
      )}
      {runner && correcting && <CorrectForm game={game} runner={runner} onDone={() => setCorrecting(false)} />}
    </li>
  );
}

interface RoundsSectionProps {
  rounds: TournamentLiveRound[];
  /** El runner del organizador, que puede corregir resultados; null para los demás. */
  runner: ActionRunner | null;
}

/** Las rondas ya lanzadas, la más nueva primero, con cada partida enlazada y su resultado. */
export function RoundsSection({ rounds, runner }: RoundsSectionProps) {
  const { t } = useI18n();
  return (
    <section className="card" aria-labelledby="tournament-rounds-title" data-testid="tournament-rounds-list">
      <h2 id="tournament-rounds-title">{t('tournament.live.rounds.title')}</h2>
      {[...rounds].reverse().map((round) => (
        <div key={round.round} className="tournament-round">
          <h3>{t('tournament.live.round.title', { round: round.round })}</h3>
          <ul className="tournament-games">
            {round.games.map((game) => (
              <GameItem key={game.gameId} game={game} runner={runner} />
            ))}
            {round.bye !== null && (
              <li className="tournament-game" data-testid="tournament-bye">
                {t('tournament.live.bye', { name: displayName(round.bye, t) })}
              </li>
            )}
          </ul>
        </div>
      ))}
    </section>
  );
}
