import type { RateLimiter } from './env';
import { json } from './http';

/** Segundos que se le piden esperar a quien se pasó del límite (el período de los bindings). */
const RETRY_AFTER_SECONDS = 60;

/** `null` si el pedido pasa; si no, la respuesta 429. Sin binding (tests, otros entornos) no se limita. */
export async function rateLimited(limiter: RateLimiter | undefined, key: string): Promise<Response | null> {
  if (!limiter) return null;
  const { success } = await limiter.limit({ key });
  if (success) return null;
  return json({ ok: false, error: 'rate_limited' }, 429, {
    'retry-after': String(RETRY_AFTER_SECONDS),
    'cache-control': 'no-store',
  });
}

/** IP del cliente según Cloudflare; la Pages Function reenvía los headers tal cual. */
export function clientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip') ?? 'unknown';
}
