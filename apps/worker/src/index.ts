export interface Env {
  DB: D1Database;
  APP_ENV: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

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

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);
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
