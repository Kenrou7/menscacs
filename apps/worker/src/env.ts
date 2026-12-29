/** Lo que usamos del binding de Rate Limiting de Cloudflare. */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  DB: D1Database;
  GAME: DurableObjectNamespace;
  LOBBY: DurableObjectNamespace;
  TOURNAMENT: DurableObjectNamespace;
  APP_ENV: string;
  /** Límites de pedidos (binding de Rate Limiting); sin binding no se limita. */
  AUTH_LIMITER?: RateLimiter;
  GAME_LIMITER?: RateLimiter;
  TOURNAMENT_LIMITER?: RateLimiter;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}

/** Lo que los tests reemplazan: red, reloj y azar. */
export interface Deps {
  fetch: typeof fetch;
  /** Milisegundos desde la época. */
  now: () => number;
  /** Número en [0, 1), como Math.random. */
  random: () => number;
}

export const defaultDeps: Deps = {
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  random: () => Math.random(),
};

/** El ingreso de prueba existe únicamente con `APP_ENV=local` (wrangler dev y CI). */
export function testLoginEnabled(env: Env): boolean {
  return env.APP_ENV === 'local';
}

export function googleEnabled(env: Env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID) && Boolean(env.GOOGLE_CLIENT_SECRET);
}

export function flags(env: Env): { googleEnabled: boolean; testLoginEnabled: boolean } {
  return { googleEnabled: googleEnabled(env), testLoginEnabled: testLoginEnabled(env) };
}
