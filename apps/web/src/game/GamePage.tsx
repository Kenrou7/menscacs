import { Link } from '../components/Link';
import { useI18n } from '../i18n';
import { usePathname } from '../router/navigation';
import { matchRoute } from '../router/routes';
import { useSession } from '../session/useSession';
import { colorOf } from './actions';
import { GameScreen } from './GameScreen';
import { useLiveGame } from './useLiveGame';

function LiveGamePage({ id }: { id: string }) {
  const { t } = useI18n();
  const session = useSession();
  const live = useLiveGame(id);
  const username = session.status === 'ready' ? (session.info.user?.username ?? null) : null;

  if (live.notFound) {
    return (
      <>
        <h1>{t('game.notFound.title')}</h1>
        <p className="lead">{t('game.notFound.body')}</p>
        <Link to="/" className="button secondary">
          {t('nav.home')}
        </Link>
      </>
    );
  }
  // Se espera a la sesión para saber de qué lado se juega y no girar el tablero después.
  if (!live.snapshot || session.status === 'loading') {
    return (
      <>
        <h1>{t('page.game.title')}</h1>
        <p role="status">{t('game.loading')}</p>
      </>
    );
  }
  return <GameScreen snapshot={live.snapshot} mine={colorOf(live.snapshot.view, username)} live={live} />;
}

/** `/game/:id`: el `key` reinicia todo el estado al pasar de una partida a otra. */
export function GamePage() {
  const id = matchRoute(usePathname()).params.id ?? '';
  return <LiveGamePage key={id} id={id} />;
}
