import { displayName, hasProfile } from '../i18n/displayName';
import { useI18n } from '../i18n';
import { Link } from './Link';

/** El nombre de un jugador con link a su perfil; una cuenta eliminada se muestra como texto. */
export function PlayerLink({ username }: { username: string }) {
  const { t } = useI18n();
  const name = displayName(username, t);
  if (!hasProfile(username)) return <span>{name}</span>;
  return <Link to={`/player/${encodeURIComponent(username)}`}>{name}</Link>;
}
