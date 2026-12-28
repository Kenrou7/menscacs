export const TEST_CLIENT_ID = 'cliente-de-prueba.apps.example';
export const TEST_CLIENT_SECRET = 'secreto-de-prueba';
export const TEST_EMAIL = 'pepe.privado@example.com';

export interface TokenRequest {
  url: string;
  params: URLSearchParams;
}

export function fakeIdToken(claims: Record<string, unknown>): string {
  const encode = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'none' })}.${encode(claims)}.firma`;
}

export function validClaims(nowMs: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    iss: 'https://accounts.google.com',
    aud: TEST_CLIENT_ID,
    exp: Math.floor(nowMs / 1000) + 3600,
    sub: 'google-sub-1',
    email: TEST_EMAIL,
    ...overrides,
  };
}

/** `fetch` falso del endpoint de tokens de Google; registra los pedidos recibidos. */
export function fakeGoogleFetch(idToken: () => string): { fetch: typeof fetch; requests: TokenRequest[] } {
  const requests: TokenRequest[] = [];
  const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    requests.push({ url: String(input), params: new URLSearchParams(String(init?.body)) });
    return Response.json({ id_token: idToken(), access_token: 'no-se-usa' });
  };
  return { fetch: fakeFetch as typeof fetch, requests };
}
