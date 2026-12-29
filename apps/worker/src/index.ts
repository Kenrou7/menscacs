import { handleAccount } from './account';
import { handleAnalysis } from './analysis';
import { handleAuth } from './auth';
import { defaultDeps, type Deps, type Env } from './env';
import { GameRoom } from './game/room';
import { handleGames } from './games';
import { json } from './http';
import { Lobby } from './lobby/lobby';
import { handleLobby } from './lobby/routes';
import { handlePlayers } from './players';
import { TournamentRoom } from './tournaments/room';
import { handleTournaments } from './tournaments/routes';

export type { Env };
export { GameRoom, Lobby, TournamentRoom };

async function health(env: Env): Promise<Response> {
  try {
    await env.DB.prepare('SELECT 1 AS ok').first();
    return json({ ok: true, env: env.APP_ENV, db: true });
  } catch (error) {
    console.error('health: falló la consulta a D1', error);
    return json({ ok: false, env: env.APP_ENV, db: false }, 503);
  }
}

interface EchoSocket {
  accept(): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  send(data: string | ArrayBuffer): void;
}

/** Conecta el lado servidor de un WebSocket que devuelve cada mensaje tal cual. */
export function attachEcho(server: EchoSocket): void {
  server.accept();
  server.addEventListener('message', (event) => {
    const data = event.data;
    server.send(typeof data === 'string' || data instanceof ArrayBuffer ? data : String(data));
  });
}

function echo(request: Request): Response {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
    return json({ ok: false, error: 'upgrade_required' }, 426);
  }
  const pair = new WebSocketPair();
  const client = pair[0];
  const server = pair[1];
  attachEcho(server as unknown as EchoSocket);
  return new Response(null, { status: 101, webSocket: client });
}

export async function handleRequest(request: Request, env: Env, deps: Deps = defaultDeps): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname.startsWith('/api/auth/')) {
    const response = await handleAuth(request, env, deps);
    if (response) return response;
  }
  if (pathname === '/api/account' || pathname.startsWith('/api/account/')) {
    const response = await handleAccount(request, env, deps);
    if (response) return response;
  }
  if (pathname.startsWith('/api/games/') && pathname.endsWith('/analysis')) {
    const response = await handleAnalysis(request, env, deps);
    if (response) return response;
  }
  if (pathname === '/api/games' || pathname.startsWith('/api/games/')) {
    const response = await handleGames(request, env, deps);
    if (response) return response;
  }
  if (pathname.startsWith('/api/players/')) {
    const response = await handlePlayers(request, env);
    if (response) return response;
  }
  if (pathname === '/api/tournaments' || pathname.startsWith('/api/tournaments/')) {
    const response = await handleTournaments(request, env, deps);
    if (response) return response;
  }
  if (pathname === '/api/lobby/ws') {
    const response = await handleLobby(request, env, deps);
    if (response) return response;
  }
  if (request.method === 'GET') {
    if (pathname === '/api/health') return health(env);
    if (pathname === '/api/ws/echo') return echo(request);
  }
  return json({ ok: false, error: 'not_found' }, 404);
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env);
  },
} satisfies ExportedHandler<Env>;
