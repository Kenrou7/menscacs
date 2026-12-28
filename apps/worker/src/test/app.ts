import type { Deps, Env } from '../env';
import { handleRequest } from '../index';
import { createTestDb, type TestDb } from './d1';
import { fakeGoogleFetch, fakeIdToken, TEST_CLIENT_ID, TEST_CLIENT_SECRET, validClaims } from './google-fake';

export const ORIGIN = 'https://menscacs.test';

export interface AppOptions {
  appEnv?: string;
  google?: boolean;
}

/** Worker con D1 real de SQLite, un navegador falso (cookies) y Google falso. */
export function createApp(options: AppOptions = {}) {
  const db: TestDb = createTestDb();
  const env: Env = {
    DB: db.d1,
    APP_ENV: options.appEnv ?? 'local',
    ...(options.google === false ? {} : { GOOGLE_CLIENT_ID: TEST_CLIENT_ID, GOOGLE_CLIENT_SECRET: TEST_CLIENT_SECRET }),
  };
  const state = { now: 1_800_000_000_000, claims: validClaims(1_800_000_000_000) };
  const google = fakeGoogleFetch(() => fakeIdToken(state.claims));
  const deps: Deps = { fetch: google.fetch, now: () => state.now };
  const cookies = new Map<string, string>();
  const bodies: string[] = [];

  /** Como un navegador: guarda y reenvía las cookies; no sigue redirecciones. */
  async function call(path: string, init: RequestInit & { origin?: string | null } = {}): Promise<Response> {
    const { origin = ORIGIN, ...rest } = init;
    const headers = new Headers(rest.headers);
    if (cookies.size > 0 && !headers.has('cookie')) headers.set('cookie', [...cookies].map(([k, v]) => `${k}=${v}`).join('; '));
    if (rest.method === 'POST' && origin !== null) headers.set('origin', origin);
    const response = await handleRequest(new Request(`${ORIGIN}${path}`, { ...rest, headers }), env, deps);
    for (const line of response.headers.getSetCookie()) {
      const [pair = ''] = line.split(';');
      const index = pair.indexOf('=');
      const name = pair.slice(0, index);
      const value = pair.slice(index + 1);
      if (/Max-Age=0/i.test(line)) cookies.delete(name);
      else cookies.set(name, value);
    }
    bodies.push(await response.clone().text());
    return response;
  }

  const post = (path: string, body?: unknown, init: { origin?: string | null } = {}): Promise<Response> =>
    call(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body), ...init });

  return { env, db, state, google, cookies, bodies, call, post };
}

export type App = ReturnType<typeof createApp>;

/** Recorre start y callback con Google falso; deja la sesión en el "navegador". */
export async function loginWithGoogle(app: App): Promise<Response> {
  const start = await app.call('/api/auth/google/start');
  const state = new URL(start.headers.get('location') ?? '').searchParams.get('state') ?? '';
  return app.call(`/api/auth/google/callback?code=codigo-123&state=${state}`);
}
