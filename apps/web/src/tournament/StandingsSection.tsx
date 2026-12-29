import type { TournamentLiveStanding, TournamentSystem } from '@menscacs/core';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { formatPoints } from './liveDisplay';

/** El primer desempate depende del sistema: resultado entre ellos en americano, Buchholz en suizo. */
function firstTiebreak(row: TournamentLiveStanding, system: TournamentSystem): number {
  return (system === 'swiss' ? row.tiebreaks.buchholz : row.tiebreaks.headToHead) ?? 0;
}

/** Tabla de posiciones con los desempates; quien se retiró o quedó anulado lo dice con texto. */
export function StandingsSection({ standings, system }: { standings: TournamentLiveStanding[]; system: TournamentSystem }) {
  const { t } = useI18n();
  return (
    <section className="card" aria-labelledby="tournament-standings-title">
      <h2 id="tournament-standings-title">{t('tournament.live.standings.title')}</h2>
      <div className="table-scroll">
        <table className="tournament-standings" data-testid="tournament-standings">
          <thead>
            <tr>
              <th scope="col">{t('tournament.live.col.rank')}</th>
              <th scope="col">{t('tournament.live.col.player')}</th>
              <th scope="col">{t('tournament.live.col.points')}</th>
              <th scope="col">{t('tournament.live.col.played')}</th>
              <th scope="col">{t(system === 'swiss' ? 'tournament.live.col.buchholz' : 'tournament.live.col.headToHead')}</th>
              <th scope="col">{t('tournament.live.col.sonnebornBerger')}</th>
            </tr>
          </thead>
          <tbody>
            {standings.map((row) => (
              <tr key={row.username} data-testid="standing-row">
                <td>{row.rank}</td>
                <th scope="row">
                  <Link to={`/player/${encodeURIComponent(row.username)}`}>{row.username}</Link>
                  {row.annulled ? (
                    <span className="hint"> · {t('tournament.live.standings.annulled')}</span>
                  ) : (
                    row.withdrawn && <span className="hint"> · {t('tournament.live.standings.withdrawn')}</span>
                  )}
                </th>
                <td>{formatPoints(row.points)}</td>
                <td>{row.played}</td>
                <td>{formatPoints(firstTiebreak(row, system))}</td>
                <td>{formatPoints(row.tiebreaks.sonnebornBerger)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
