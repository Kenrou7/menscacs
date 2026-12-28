export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

/** Respuesta con datos de sesión: nunca se cachea. */
export function jsonNoStore(body: unknown, status = 200, cookies: string[] = []): Response {
  const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

export function redirect(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ location, 'cache-control': 'no-store' });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(null, { status: 302, headers });
}

export function parseCookies(header: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    if (name !== '' && !(name in cookies)) cookies[name] = part.slice(index + 1).trim();
  }
  return cookies;
}

/**
 * Siempre HttpOnly + Secure + SameSite=Lax. Lax y no Strict porque el regreso de Google
 * es una navegación entre sitios y con Strict la cookie de estado no viajaría.
 * Los navegadores aceptan Secure en http://localhost.
 */
export function serializeCookie(name: string, value: string, options: { maxAge: number; path?: string }): string {
  const path = options.path ?? '/';
  return `${name}=${value}; Max-Age=${options.maxAge}; Path=${path}; HttpOnly; Secure; SameSite=Lax`;
}
