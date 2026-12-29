import type { LiveGameView } from '@menscacs/core';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { Countdown } from './Countdown';
import { tournamentPath } from './display';
import { useFollowGame } from './useFollowGame';
import { useTournamentLive } from './useTournamentLive';

/**
 * Aviso de una partida de torneo: vuelta al torneo y, al terminar la partida, la espera de la ronda
 * siguiente con su cuenta regresiva (quien jugó pasa solo a la próxima partida cuando el torneo la lanza).
 * Mientras se juega no abre otra conexión: la partida ya tiene la suya.
 */
export function GameBanner({ view, isPlayer }: { view: LiveGameView; isPlayer: boolean }) {
  const { t } = useI18n();
  const tournament = view.tournament;
  const following = tournament !== null && isPlayer && view.status !== 'started';
  const { snapshot } = useTournamentLive(tournament?.id ?? '', following);
  // En esta pantalla ya se está en `view.id`: solo cuenta como nueva otra partida.
  useFollowGame(snapshot?.live.viewer.currentGameId ?? null, view.id);
  if (!tournament) return null;
  const live = following ? snapshot?.live : undefined;
  const waiting = live?.phase === 'playing' && live.viewer.currentGameId === null && !live.viewer.withdrawn;
  return (
    <div className="notice" data-testid="tournament-game-banner">
      <p>{t('game.tournament.label', { round: tournament.round })}</p>
      {snapshot && live?.phase === 'break' && <Countdown snapshot={snapshot} label="game.tournament.next" />}
      {waiting && <p role="status">{t('game.tournament.waiting')}</p>}
      {live?.phase === 'finished' && <p role="status">{t('game.tournament.finished')}</p>}
      <Link to={tournamentPath(tournament.id)} className="button secondary" data-testid="back-to-tournament">
        {t('game.tournament.back')}
      </Link>
    </div>
  );
}
