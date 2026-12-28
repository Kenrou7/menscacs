import {
  parseTestLoginRequest,
  parseUsernameRequest,
  validateUsername,
  type AuthErrorCode,
  type SessionInfo,
} from '@menscacs/core';
import { pkceChallenge, randomToken, timingSafeEqual } from './crypto';
import { googleEnabled, testLoginEnabled, type Deps, type Env } from './env';
import { exchangeCode, buildAuthUrl } from './google';
import { json, jsonNoStore, parseCookies, redirect, serializeCookie } from './http';
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSession,
  deleteSession,
  sessionToken,
  sessionUser,
  userForToken,
} from './sessions';
import { buildSessionInfo, claimUsername, createTestUser, upsertGoogleUser } from './users';

const OAUTH_COOKIE = 'menscacs_oauth';
const OAUTH_TTL_SECONDS = 600;
const OAUTH_PATH = '/api/auth';

const clearOauthCookie = (): string => serializeCookie(OAUTH_COOKIE, '', { maxAge: 0, path: OAUTH_PATH });
const clearSessionCookie = (): string => serializeCookie(SESSION_COOKIE, '', { maxAge: 0 });
const sessionCookie = (token: string): string =>
  serializeCookie(SESSION_COOKIE, token, { maxAge: SESSION_TTL_SECONDS });

const STATUS: Record<AuthErrorCode, number> = {
  invalid_body: 400,
  invalid_username: 400,
  invalid_elo: 400,
  invalid_name: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  username_taken: 409,
  username_already_set: 409,
  google_disabled: 503,
};

function fail(error: AuthErrorCode): Response {
  return jsonNoStore({ ok: false, error }, STATUS[error]);
}

/** Origen público: la Pages Function reenvía la request original, así que coincide con el del navegador. */
function originOf(request: Request): string {
  return new URL(request.url).origin;
}

/** Defensa CSRF extra a SameSite: si el navegador manda Origin, tiene que ser el propio. */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  return origin === null || origin === originOf(request);
}

async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false }> {
  const text = await request.text();
  if (text === '') return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

function flags(env: Env): { googleEnabled: boolean; testLoginEnabled: boolean } {
  return { googleEnabled: googleEnabled(env), testLoginEnabled: testLoginEnabled(env) };
}

async function googleStart(request: Request, env: Env): Promise<Response> {
  if (!googleEnabled(env) || !env.GOOGLE_CLIENT_ID) return fail('google_disabled');
  const state = randomToken(24);
  const verifier = randomToken(48);
  const location = buildAuthUrl({
    clientId: env.GOOGLE_CLIENT_ID,
    redirectUri: `${originOf(request)}/api/auth/google/callback`,
    state,
    codeChallenge: await pkceChallenge(verifier),
  });
  const cookie = serializeCookie(OAUTH_COOKIE, `${state}.${verifier}`, {
    maxAge: OAUTH_TTL_SECONDS,
    path: OAUTH_PATH,
  });
  return redirect(location, [cookie]);
}

/** Devuelve el verifier si la cookie y el `state` de la query coinciden. */
function verifyState(request: Request, queryState: string | null): string | null {
  const stored = parseCookies(request.headers.get('cookie'))[OAUTH_COOKIE];
  const [state, verifier] = (stored ?? '').split('.');
  if (!state || !verifier || !queryState || !timingSafeEqual(state, queryState)) return null;
  return verifier;
}

async function googleCallback(request: Request, env: Env, deps: Deps): Promise<Response> {
  const failure = (reason: string): Response => redirect(`/login?error=${reason}`, [clearOauthCookie()]);
  if (!googleEnabled(env) || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return failure('failed');
  const query = new URL(request.url).searchParams;
  const verifier = verifyState(request, query.get('state'));
  if (!verifier) return failure('state');
  if (query.get('error')) return failure('denied');
  const code = query.get('code');
  if (!code) return failure('failed');

  let userId: string;
  try {
    const identity = await exchangeCode(deps.fetch, {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      redirectUri: `${originOf(request)}/api/auth/google/callback`,
      code,
      verifier,
      now: deps.now(),
    });
    userId = await upsertGoogleUser(env.DB, identity, deps.now());
  } catch (error) {
    console.error('auth: falló el ingreso con Google', error);
    return failure('failed');
  }
  const token = await createSession(env.DB, userId, deps.now());
  const user = await userForToken(env.DB, token, deps.now());
  return redirect(user?.username ? '/' : '/onboarding', [clearOauthCookie(), sessionCookie(token)]);
}

async function me(request: Request, env: Env, deps: Deps): Promise<Response> {
  const user = await sessionUser(env.DB, request, deps.now());
  return jsonNoStore(await buildSessionInfo(env.DB, user, flags(env)));
}

async function setUsername(request: Request, env: Env, deps: Deps): Promise<Response> {
  const user = await sessionUser(env.DB, request, deps.now());
  if (!user) return fail('unauthorized');
  const body = await readJson(request);
  const parsed = parseUsernameRequest(body.ok ? body.value : null);
  if (!parsed.ok) return fail(parsed.error);
  const result = await claimUsername(env.DB, user.id, parsed.value.username, parsed.value.elo);
  if (result === 'taken') return fail('username_taken');
  if (result === 'already_set') return fail('username_already_set');
  const info: SessionInfo = await buildSessionInfo(env.DB, { id: user.id, username: parsed.value.username }, flags(env));
  return jsonNoStore(info);
}

async function logout(request: Request, env: Env): Promise<Response> {
  const token = sessionToken(request);
  if (token) await deleteSession(env.DB, token);
  return jsonNoStore({ ok: true }, 200, [clearSessionCookie()]);
}

async function testLogin(request: Request, env: Env, deps: Deps): Promise<Response> {
  const body = await readJson(request);
  const parsed = parseTestLoginRequest(body.ok ? body.value : null);
  if (!parsed.ok) return fail(parsed.error);
  const requested = parsed.value.name === undefined ? null : validateUsername(parsed.value.name);
  const userId = await createTestUser(env.DB, requested?.ok ? requested.value : null, deps.now());
  const token = await createSession(env.DB, userId, deps.now());
  const user = await userForToken(env.DB, token, deps.now());
  return jsonNoStore(await buildSessionInfo(env.DB, user, flags(env)), 200, [sessionCookie(token)]);
}

/** Rutas de `/api/auth/*`; devuelve null si la ruta no es de este módulo. */
export async function handleAuth(request: Request, env: Env, deps: Deps): Promise<Response | null> {
  const route = `${request.method} ${new URL(request.url).pathname}`;
  switch (route) {
    case 'GET /api/auth/google/start':
      return googleStart(request, env);
    case 'GET /api/auth/google/callback':
      return googleCallback(request, env, deps);
    case 'GET /api/auth/me':
      return me(request, env, deps);
    case 'POST /api/auth/username':
      return sameOrigin(request) ? setUsername(request, env, deps) : fail('forbidden');
    case 'POST /api/auth/logout':
      return sameOrigin(request) ? logout(request, env) : fail('forbidden');
    case 'POST /api/auth/test-login':
      // Idéntico a una ruta inexistente: en dev y producción el ingreso de prueba no existe.
      if (!testLoginEnabled(env)) return json({ ok: false, error: 'not_found' }, 404);
      return sameOrigin(request) ? testLogin(request, env, deps) : fail('forbidden');
    default:
      return null;
  }
}
