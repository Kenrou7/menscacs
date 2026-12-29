import type { TournamentCrossCell, TournamentCrosstable, TournamentLiveStanding } from '@menscacs/core';
import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { displayName } from '../i18n/displayName';
import { crossCellAriaKey, crossCellText, crossOutcomeKey } from './crossDisplay';
import { formatPoints } from './liveDisplay';

interface CellProps {
  cell: TournamentCrossCell;
  row: string;
  col: string;
}

/** Un resultado: con partida lleva a ella; por retiro es solo texto marcado con asterisco. */
function ResultCell({ cell, row, col }: CellProps) {
  const { t } = useI18n();
  const label = t(crossCellAriaKey(cell), { row, col, outcome: t(crossOutcomeKey(cell.score)) });
  if (cell.gameId === null) {
    return (
      <span className="cross-result" title={t('tournament.cross.forfeit.title')} aria-label={label} role="img">
        {crossCellText(cell)}
      </span>
    );
  }
  return (
    <Link to={`/game/${encodeURIComponent(cell.gameId)}`} className="cross-result" aria-label={label} data-testid="cross-result">
      {crossCellText(cell)}
    </Link>
  );
}

function CrossCell({ cells, row, col }: { cells: TournamentCrossCell[] | null; row: string; col: string }) {
  const { t } = useI18n();
  if (cells === null) {
    return (
      <td className="cross-self">
        <span aria-hidden="true">–</span>
        <span className="tournament-sr">{t('tournament.cross.self')}</span>
      </td>
    );
  }
  if (cells.length === 0) {
    return (
      <td>
        <span className="tournament-sr">{t('tournament.cross.pending')}</span>
      </td>
    );
  }
  return (
    <td>
      {cells.map((cell, i) => (
        <ResultCell key={`${cell.gameId ?? 'forfeit'}-${i}`} cell={cell} row={row} col={col} />
      ))}
    </td>
  );
}

interface CrosstableSectionProps {
  crosstable: TournamentCrosstable;
  standings: TournamentLiveStanding[];
}

/**
 * Cuadro de cruces del americano: filas y columnas en el orden de la tabla. En celular se desplaza en
 * horizontal y la columna del nombre queda fija. Nada depende solo del color.
 */
export function CrosstableSection({ crosstable, standings }: CrosstableSectionProps) {
  const { t } = useI18n();
  const { players, cells } = crosstable;
  const points = new Map(standings.map((row) => [row.username, row.points]));
  const shown = (name: string): string => displayName(name, t);
  return (
    <section className="card" aria-labelledby="tournament-cross-title" data-testid="tournament-crosstable">
      <h2 id="tournament-cross-title">{t('tournament.cross.title')}</h2>
      <p className="hint">{t('tournament.cross.legend')}</p>
      <div className="table-scroll">
        <table className="tournament-cross">
          <thead>
            <tr>
              <th scope="col" className="cross-name">
                {t('tournament.live.col.player')}
              </th>
              {players.map((name, i) => (
                <th key={name} scope="col" title={shown(name)} aria-label={`${i + 1}. ${shown(name)}`}>
                  {i + 1}
                </th>
              ))}
              <th scope="col">{t('tournament.live.col.points')}</th>
            </tr>
          </thead>
          <tbody>
            {players.map((row, i) => (
              <tr key={row} data-testid="cross-row">
                <th scope="row" className="cross-name">
                  {i + 1}. {shown(row)}
                </th>
                {players.map((col, j) => (
                  <CrossCell key={col} cells={cells[i]?.[j] ?? null} row={shown(row)} col={shown(col)} />
                ))}
                <td>{formatPoints(points.get(row) ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
