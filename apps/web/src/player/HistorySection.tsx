import { TIME_CATEGORIES, type PlayerGamesPage } from '@menscacs/core';
import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { browserFetch } from '../session/api';
import { fetchPlayerGames } from './api';
import { GameRow } from './GameRow';
import {
  filterKey,
  gamesQuery,
  hasFilters,
  NO_FILTERS,
  parseCategoryOption,
  parseResultOption,
  RESULT_OPTIONS,
  type HistoryFilters,
} from './history';

type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: PlayerGamesPage };

/** Mientras lo guardado no sea de la consulta actual, se está cargando. */
function useGames(username: string, filters: HistoryFilters, page: number): Load {
  const query = `${username}${gamesQuery(filters, page)}`;
  const [done, setDone] = useState<{ query: string; load: Load } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void fetchPlayerGames(browserFetch, username, filters, page).then((result) => {
      if (cancelled) return;
      setDone({ query, load: result.ok ? { state: 'ready', data: result.value } : { state: 'error' } });
    });
    return () => {
      cancelled = true;
    };
  }, [username, filters, page, query]);
  return done?.query === query ? done.load : { state: 'loading' };
}

function Filters({ filters, onChange }: { filters: HistoryFilters; onChange: (next: HistoryFilters) => void }) {
  const { t } = useI18n();
  return (
    <div className="history-filters">
      <div className="field">
        <label htmlFor="player-filter-result">{t('player.filter.result')}</label>
        <select
          id="player-filter-result"
          value={filters.result}
          onChange={(event) => onChange({ ...filters, result: parseResultOption(event.target.value) })}
        >
          <option value="">{t('player.filter.allResults')}</option>
          {RESULT_OPTIONS.map((outcome) => (
            <option key={outcome} value={outcome}>
              {t(filterKey(outcome))}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="player-filter-category">{t('player.filter.category')}</label>
        <select
          id="player-filter-category"
          value={filters.category}
          onChange={(event) => onChange({ ...filters, category: parseCategoryOption(event.target.value) })}
        >
          <option value="">{t('player.filter.allCategories')}</option>
          {TIME_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {t(`category.${category}`)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function Pager({ data, onPage }: { data: PlayerGamesPage; onPage: (page: number) => void }) {
  const { t } = useI18n();
  return (
    <nav className="history-pager" aria-label={t('player.pager.label')}>
      <button type="button" className="button secondary" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>
        {t('player.pager.previous')}
      </button>
      <span data-testid="player-page">{t('player.pager.page', { page: data.page })}</span>
      <button type="button" className="button secondary" disabled={!data.hasMore} onClick={() => onPage(data.page + 1)}>
        {t('player.pager.next')}
      </button>
    </nav>
  );
}

/** Historial paginado con filtros por resultado y categoría; cambiar un filtro vuelve a la página 1. */
export function HistorySection({ username }: { username: string }) {
  const { t } = useI18n();
  const [filters, setFilters] = useState<HistoryFilters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const load = useGames(username, filters, page);

  function changeFilters(next: HistoryFilters): void {
    setFilters(next);
    setPage(1);
  }

  return (
    <section className="card" aria-labelledby="player-history-title">
      <h2 id="player-history-title">{t('player.history.title')}</h2>
      <Filters filters={filters} onChange={changeFilters} />
      {load.state === 'loading' && <p role="status">{t('player.history.loading')}</p>}
      {load.state === 'error' && (
        <p className="error" role="alert">
          {t('player.error')}
        </p>
      )}
      {load.state === 'ready' && load.data.games.length === 0 && page === 1 && (
        <p className="hint">{t(hasFilters(filters) ? 'player.history.emptyFiltered' : 'player.history.empty')}</p>
      )}
      {load.state === 'ready' && load.data.games.length > 0 && (
        <ul className="history-games">
          {load.data.games.map((entry) => (
            <GameRow key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
      {load.state === 'ready' && (load.data.page > 1 || load.data.hasMore) && <Pager data={load.data} onPage={setPage} />}
    </section>
  );
}
