export type RouteName =
  | 'home'
  | 'play'
  | 'challenge'
  | 'game'
  | 'analysis'
  | 'board'
  | 'tournaments'
  | 'tournamentNew'
  | 'tournament'
  | 'player'
  | 'settings'
  | 'login'
  | 'onboarding'
  | 'privacy'
  | 'notFound';

export interface Route {
  name: RouteName;
  params: Record<string, string>;
}

/** Patrones en orden: los fijos van antes que los que tienen parámetros. */
const PATTERNS: readonly { name: RouteName; path: string }[] = [
  { name: 'home', path: '/' },
  { name: 'play', path: '/play' },
  { name: 'challenge', path: '/challenge/:id' },
  { name: 'game', path: '/game/:id' },
  { name: 'analysis', path: '/game/:id/analysis' },
  { name: 'tournaments', path: '/tournaments' },
  { name: 'tournamentNew', path: '/tournaments/new' },
  { name: 'tournament', path: '/tournaments/:id' },
  { name: 'player', path: '/player/:username' },
  { name: 'settings', path: '/settings' },
  { name: 'login', path: '/login' },
  { name: 'onboarding', path: '/onboarding' },
  { name: 'privacy', path: '/privacy' },
  { name: 'board', path: '/board' },
];

const NOT_FOUND: Route = { name: 'notFound', params: {} };

function segments(path: string): string[] {
  return path.split('/').filter((part) => part !== '');
}

function matchPattern(pattern: string, parts: string[]): Record<string, string> | null {
  const expected = segments(pattern);
  if (expected.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (const [index, piece] of expected.entries()) {
    const actual = parts[index] as string;
    if (piece.startsWith(':')) {
      try {
        params[piece.slice(1)] = decodeURIComponent(actual);
      } catch {
        // Un % mal formado en la URL no es una ruta válida: se trata como no encontrada.
        return null;
      }
    } else if (piece !== actual) {
      return null;
    }
  }
  return params;
}

/** Resuelve una ruta a partir del pathname; tolera la barra final. */
export function matchRoute(pathname: string): Route {
  const parts = segments(pathname);
  for (const { name, path } of PATTERNS) {
    const params = matchPattern(path, parts);
    if (params) return { name, params };
  }
  return NOT_FOUND;
}
