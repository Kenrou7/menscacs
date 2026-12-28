// Smoke test contra la URL publicada.
// Uso: node scripts/deploy/smoke.mjs <baseUrl> <dev|production>
import { fileURLToPath } from 'node:url';

// En el primer deploy el DNS del subdominio nuevo de pages.dev tardó ~3 min: 5 min de margen.
const ATTEMPTS = 30;
const DELAY_MS = 10000;

/** Valida la respuesta de /api/health; devuelve el problema o null. */
export function validateHealth(status, body, expectedEnv) {
  if (status !== 200) return `/api/health respondió HTTP ${status}`;
  if (!body || body.ok !== true) return '/api/health no devolvió ok:true';
  if (body.db !== true) return '/api/health no devolvió db:true';
  if (body.env !== expectedEnv) {
    return `/api/health devolvió env "${body.env}" y se esperaba "${expectedEnv}"`;
  }
  return null;
}

/** Valida la portada; devuelve el problema o null. */
export function validateHome(status, contentType) {
  if (status !== 200) return `/ respondió HTTP ${status}`;
  if (!String(contentType ?? '').includes('text/html')) return `/ no devolvió HTML (${contentType})`;
  return null;
}

export function wsUrl(baseUrl) {
  const url = new URL('/api/ws/echo', baseUrl);
  url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:';
  return url.toString();
}

export function parseArgs(argv) {
  const [baseUrl, expectedEnv] = argv;
  if (!baseUrl || !['dev', 'production'].includes(expectedEnv)) {
    throw new Error('Uso: smoke.mjs <baseUrl> <dev|production>');
  }
  new URL(baseUrl);
  return { baseUrl, expectedEnv };
}

async function checkHome(baseUrl) {
  const res = await fetch(new URL('/', baseUrl));
  return validateHome(res.status, res.headers.get('content-type'));
}

async function checkHealth(baseUrl, expectedEnv) {
  const res = await fetch(new URL('/api/health', baseUrl));
  let body = null;
  try {
    body = await res.json();
  } catch {
    // no es JSON
  }
  return validateHealth(res.status, body, expectedEnv);
}

function checkWebSocket(baseUrl, timeoutMs = 10000) {
  const text = `smoke-${Math.random().toString(36).slice(2)}`;
  return new Promise((resolve) => {
    const ws = new WebSocket(wsUrl(baseUrl));
    const done = (problem) => {
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        // ya cerrado
      }
      resolve(problem);
    };
    const timer = setTimeout(() => done('WebSocket: sin eco a tiempo'), timeoutMs);
    ws.addEventListener('open', () => ws.send(text));
    ws.addEventListener('message', (event) =>
      done(event.data === text ? null : `WebSocket: eco inesperado "${event.data}"`),
    );
    ws.addEventListener('error', () => done('WebSocket: error de conexión'));
    ws.addEventListener('close', () => done('WebSocket: cerrado antes del eco'));
  });
}

async function runChecks(baseUrl, expectedEnv) {
  const checks = [
    ['portada', () => checkHome(baseUrl)],
    ['health', () => checkHealth(baseUrl, expectedEnv)],
    ['websocket', () => checkWebSocket(baseUrl)],
  ];
  for (const [name, run] of checks) {
    let problem;
    try {
      problem = await run();
    } catch (error) {
      // fetch solo dice "fetch failed"; la causa (DNS, TLS, conexión) viene en error.cause.
      const cause = error.cause?.code ?? error.cause?.message;
      problem = `${name}: ${error.message}${cause ? ` (${cause})` : ''}`;
    }
    if (problem) return problem;
    console.log(`ok: ${name}`);
  }
  return null;
}

async function main() {
  const { baseUrl, expectedEnv } = parseArgs(process.argv.slice(2));
  let problem = null;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    problem = await runChecks(baseUrl, expectedEnv);
    if (!problem) {
      console.log(`Smoke OK en ${baseUrl} (${expectedEnv}).`);
      return;
    }
    console.error(`Intento ${attempt}/${ATTEMPTS}: ${problem}`);
    if (attempt < ATTEMPTS) await new Promise((r) => setTimeout(r, DELAY_MS));
  }
  throw new Error(`Smoke falló en ${baseUrl}: ${problem}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  // Salida explícita: el WebSocket y las conexiones keep-alive de fetch dejan vivo
  // el event loop y el proceso no terminaba aunque el smoke diera OK.
  main().then(
    () => process.exit(0),
    (error) => {
      console.error(`smoke: ${error.message}`);
      process.exit(1);
    },
  );
}
