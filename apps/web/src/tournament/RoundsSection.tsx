import type { TournamentLiveGame, TournamentLiveRound } from '@menscacs/core';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { resultKey, resultLabel } from './liveDisplay';

function GameItem({ game }: { game: TournamentLiveGame }) {
  const { t } = useI18n();
  const label = resultLabel(game.result);
  return (
    <li className="tournament-game" data-testid="tournament-game">
      <Link
        to={`/game/${encodeURIComponent(game.gameId)}`}
        aria-label={t('tournament.live.game.aria', { white: game.white, black: game.black })}
      >
        {game.white} – {game.black}
      </Link>
      {/* El resultado va en símbolos y con palabras: no depende solo del color ni de la notación. */}
      {label !== null && game.result !== null ? (
        <strong className="tournament-result" title={t(resultKey(game.result))} aria-label={t(resultKey(game.result))}>
          {label}
        </strong>
      ) : (
        <span className="hint">{t('tournament.live.game.inProgress')}</span>
      )}
    </li>
  );
}

/** Las rondas ya lanzadas, la más nueva primero, con cada partida enlazada y su resultado. */
export function RoundsSection({ rounds }: { rounds: TournamentLiveRound[] }) {
  const { t } = useI18n();
  return (
    <section className="card" aria-labelledby="tournament-rounds-title" data-testid="tournament-rounds-list">
      <h2 id="tournament-rounds-title">{t('tournament.live.rounds.title')}</h2>
      {[...rounds].reverse().map((round) => (
        <div key={round.round} className="tournament-round">
          <h3>{t('tournament.live.round.title', { round: round.round })}</h3>
          <ul className="tournament-games">
            {round.games.map((game) => (
              <GameItem key={game.gameId} game={game} />
            ))}
            {round.bye !== null && (
              <li className="tournament-game" data-testid="tournament-bye">
                {t('tournament.live.bye', { name: round.bye })}
              </li>
            )}
          </ul>
        </div>
      ))}
    </section>
  );
}
