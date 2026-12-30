import { useI18n } from '../i18n';
import { useSession } from '../session/useSession';
import { Link } from './Link';

interface AccountNavProps {
  pathname: string;
  /** Cierra el menú del celular al elegir algo. */
  onNavigate: () => void;
}

/** Los ítems de cuenta del menú: ingresar, elegir nombre, o el nombre con "Salir". */
export function AccountNav({ pathname, onNavigate }: AccountNavProps) {
  const { t } = useI18n();
  const session = useSession();

  // Mientras carga no se muestra nada, para que "Ingresar" no parpadee.
  if (session.status === 'loading') return null;
  const user = session.status === 'ready' ? session.info.user : null;

  if (!user) {
    return (
      <li>
        <Link
          to="/login"
          className="nav-link"
          aria-current={pathname === '/login' ? 'page' : undefined}
          onClick={onNavigate}
        >
          {t('nav.login')}
        </Link>
      </li>
    );
  }

  if (!user.username) {
    return (
      <li>
        <Link
          to="/onboarding"
          className="nav-link"
          aria-current={pathname === '/onboarding' ? 'page' : undefined}
          onClick={onNavigate}
        >
          {t('nav.chooseName')}
        </Link>
      </li>
    );
  }

  const profilePath = `/player/${encodeURIComponent(user.username)}`;
  return (
    <>
      <li>
        <Link
          to={profilePath}
          className="nav-link nav-user"
          aria-current={pathname === profilePath ? 'page' : undefined}
          onClick={onNavigate}
        >
          {user.username}
        </Link>
      </li>
      <li>
        <button
          type="button"
          className="nav-link nav-button"
          onClick={() => {
            onNavigate();
            void session.actions.logout();
          }}
        >
          {t('nav.logout')}
        </button>
      </li>
    </>
  );
}
