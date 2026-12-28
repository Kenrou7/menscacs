import { fromBase64Url } from './crypto';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

export interface GoogleIdentity {
  sub: string;
  email: string | null;
}

export function buildAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state: params.state,
    code_challenge: params.codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return url.toString();
}

function decodePayload(idToken: string): Record<string, unknown> {
  const payload = idToken.split('.')[1];
  if (!payload) throw new Error('google: id_token mal formado');
  const parsed: unknown = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
  if (typeof parsed !== 'object' || parsed === null) throw new Error('google: id_token mal formado');
  return parsed as Record<string, unknown>;
}

/**
 * Valida los claims del id_token. La firma no se verifica: el token llegó directo del
 * endpoint de Google por TLS (OIDC Core 3.1.3.7 lo permite en ese caso).
 */
export function readIdToken(idToken: string, clientId: string, nowMs: number): GoogleIdentity {
  const claims = decodePayload(idToken);
  if (typeof claims.iss !== 'string' || !ISSUERS.includes(claims.iss)) throw new Error('google: iss inválido');
  const aud = claims.aud;
  if (aud !== clientId && !(Array.isArray(aud) && aud.includes(clientId))) throw new Error('google: aud inválido');
  if (typeof claims.exp !== 'number' || claims.exp * 1000 <= nowMs) throw new Error('google: id_token vencido');
  if (typeof claims.sub !== 'string' || claims.sub === '') throw new Error('google: falta sub');
  return { sub: claims.sub, email: typeof claims.email === 'string' ? claims.email : null };
}

export async function exchangeCode(
  fetchFn: typeof fetch,
  params: { clientId: string; clientSecret: string; redirectUri: string; code: string; verifier: string; now: number },
): Promise<GoogleIdentity> {
  const response = await fetchFn(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      redirect_uri: params.redirectUri,
      code_verifier: params.verifier,
    }),
  });
  if (!response.ok) throw new Error(`google: el intercambio de código falló (${response.status})`);
  const body = (await response.json()) as { id_token?: unknown };
  if (typeof body.id_token !== 'string') throw new Error('google: la respuesta no trae id_token');
  return readIdToken(body.id_token, params.clientId, params.now);
}
