import {
  parseTestLoginRequest,
  safeReturnPath,
  parseUsernameRequest,
  validateUsername,
  type SessionInfo,
} from '@menscacs/core';
import { pkceChallenge, randomToken, timingSafeEqual } from './crypto';
import { flags, googleEnabled, testLoginEnabled, type Deps, type Env } from './env';
import { exchangeCode, buildAuthUrl } from './google';
import { json, jsonNoStore, parseCookies, redirect, serializeCookie } from './http';
import { clientIp, rateLimited } from './rate-limit';
import { fail, originOf, readJson, sameOrigin } from './request';
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  clearSessionCookie,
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
const sessionCookie = (token: string): string =>
  serializeCookie(SESSION_COOKIE, token, { maxAge: SESSION_TTL_SECONDS });

/** Ingreso con Google: son navegaciones, así que el límite vuelve a /login con el motivo. */
async function loginLimited(request: Request, env: Env): Promise<Response | null> {
  const limited = await rateLimited(env.AUTH_LIMITER, clientIp(request));
  return limited ? redirect('/login?error=rate_limited', [clearOauthCookie()]) : null;
}

async function googleStart(request: Request, env: Env): Promise<Response> {
  if (!googleEnabled(env) || !env.GOOGLE_CLIENT_ID) return fail('google_disabled');
  const limited = await loginLimited(request, env);
  if (limited) return limited;
  const state = randomToken(24);
  const verifier = randomToken(48);
  const location = buildAuthUrl({
    clientId: env.GOOGLE_CLIENT_ID,
    redirectUri: `${originOf(request)}/api/auth/google/callback`,
    state,
    codeChallenge: await pkceChallenge(verifier),
  });
  // Tercer componente opcional: a dónde volver al terminar (solo rutas internas, ver safeReturnPath).
  const next = safeReturnPath(new URL(request.url).searchParams.get('next'));
  const value = next === null ? `${state}.${verifier}` : `${state}.${verifier}.${encodeURIComponent(next)}`;
  const cookie = serializeCookie(OAUTH_COOKIE, value, {
    maxAge: OAUTH_TTL_SECONDS,
    path: OAUTH_PATH,
  });
  return redirect(location, [cookie]);
}

/** Devuelve el verifier (y la ruta de retorno, re-validada) si la cookie y el `state` de la query coinciden. */
function verifyState(request: Request, queryState: string | null): { verifier: string; next: string | null } | null {
  const stored = parseCookies(request.headers.get('cookie'))[OAUTH_COOKIE];
  const [state, verifier, ...rest] = (stored ?? '').split('.');
  if (!state || !verifier || !queryState || !timingSafeEqual(state, queryState)) return null;
  let next: string | null = null;
  try {
    next = rest.length > 0 ? safeReturnPath(decodeURIComponent(rest.join('.'))) : null;
  } catch {
    // Valor mal codificado: se ignora y se vuelve al inicio.
  }
  return { verifier, next };
}

async function googleCallback(request: Request, env: Env, deps: Deps): Promise<Response> {
  const failure = (reason: string): Response => redirect(`/login?error=${reason}`, [clearOauthCookie()]);
  if (!googleEnabled(env) || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return failure('failed');
  const limited = await loginLimited(request, env);
  if (limited) return limited;
  const query = new URL(request.url).searchParams;
  const verified = verifyState(request, query.get('state'));
  if (!verified) return failure('state');
  const { verifier, next } = verified;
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
  const onboarding = next ? `/onboarding?next=${encodeURIComponent(next)}` : '/onboarding';
  return redirect(user?.username ? (next ?? '/') : onboarding, [clearOauthCookie(), sessionCookie(token)]);
}

async function me(request: Request, env: Env, deps: Deps): Promise<Response> {
  const user = await sessionUser(env.DB, request, deps.now());
  return jsonNoStore(await buildSessionInfo(env.DB, user, flags(env)));
}

async function setUsername(request: Request, env: Env, deps: Deps): Promise<Response> {
  const user = await sessionUser(env.DB, request, deps.now());
  if (!user) return fail('unauthorized');
  if (await rateLimited(env.AUTH_LIMITER, clientIp(request))) return fail('rate_limited');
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
