// Prepara el deploy: asegura la base D1 y el proyecto de Pages, reemplaza el
// database_id marcador en apps/worker/wrangler.toml y publica la URL en $GITHUB_OUTPUT.
// Uso: node scripts/deploy/prepare.mjs --env dev|production
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const API = 'https://api.cloudflare.com/client/v4';
const PAGES_PROJECT = 'menscacs';
const WORKER_TOML = new URL('../../apps/worker/wrangler.toml', import.meta.url);

const ENVS = {
  production: {
    database: 'menscacs',
    placeholder: '00000000-0000-0000-0000-000000000001',
    branch: 'main',
    urlPrefix: '',
  },
  dev: {
    database: 'menscacs-dev',
    placeholder: '00000000-0000-0000-0000-000000000002',
    branch: 'dev',
    urlPrefix: 'dev.',
  },
};

/** Nombres y marcador según el entorno; falla si el entorno no existe. */
export function envConfig(env) {
  const config = ENVS[env];
  if (!config) throw new Error(`Entorno inválido "${env}": usar dev o production.`);
  return config;
}

/** Reemplaza el marcador por el id real; falla si no está o si el id no parece un UUID. */
export function replacePlaceholder(toml, placeholder, id) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error(`El id de la base no es un UUID válido: "${id}".`);
  }
  if (!toml.includes(placeholder)) {
    throw new Error(`No se encontró el marcador ${placeholder} en wrangler.toml.`);
  }
  return toml.split(placeholder).join(id);
}

/** URL pública: producción usa el subdominio del proyecto; dev, el alias de la rama `dev`. */
export function publicUrl(env, subdomain) {
  return `https://${envConfig(env).urlPrefix}${subdomain}`;
}

export function parseArgs(argv) {
  const i = argv.indexOf('--env');
  const env = i >= 0 ? argv[i + 1] : undefined;
  envConfig(env);
  return { env };
}

function describeErrors(body) {
  const errors = Array.isArray(body?.errors) ? body.errors : [];
  return errors.map((e) => `${e.code ?? '?'}: ${e.message ?? 'sin mensaje'}`).join('; ');
}

async function call(token, method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    // respuesta sin JSON
  }
  return { status: res.status, ok: res.ok && json?.success !== false, json };
}

function fail(what, response) {
  const detail = describeErrors(response.json) || 'sin detalle';
  throw new Error(`${what} falló (HTTP ${response.status}): ${detail}`);
}

async function ensureDatabase(token, account, name) {
  const found = await call(token, 'GET', `/accounts/${account}/d1/database?name=${encodeURIComponent(name)}`);
  if (!found.ok) fail(`Buscar la base D1 "${name}"`, found);
  const exact = (found.json.result ?? []).find((db) => db.name === name);
  if (exact) return exact.uuid;
  const created = await call(token, 'POST', `/accounts/${account}/d1/database`, { name });
  if (!created.ok) fail(`Crear la base D1 "${name}"`, created);
  return created.json.result.uuid;
}

async function ensurePagesProject(token, account) {
  const path = `/accounts/${account}/pages/projects`;
  const found = await call(token, 'GET', `${path}/${PAGES_PROJECT}`);
  if (found.ok) return found.json.result.subdomain;
  if (found.status !== 404) fail(`Buscar el proyecto de Pages "${PAGES_PROJECT}"`, found);
  const created = await call(token, 'POST', path, { name: PAGES_PROJECT, production_branch: 'main' });
  if (!created.ok) fail(`Crear el proyecto de Pages "${PAGES_PROJECT}"`, created);
  return created.json.result.subdomain;
}

async function main() {
  const { env } = parseArgs(process.argv.slice(2));
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!token || !account) {
    throw new Error('Faltan CLOUDFLARE_API_TOKEN o CLOUDFLARE_ACCOUNT_ID en el entorno.');
  }
  const config = envConfig(env);
  const id = await ensureDatabase(token, account, config.database);
  writeFileSync(WORKER_TOML, replacePlaceholder(readFileSync(WORKER_TOML, 'utf8'), config.placeholder, id));
  console.log(`Base D1 "${config.database}" lista.`);
  const subdomain = await ensurePagesProject(token, account);
  const url = publicUrl(env, subdomain);
  console.log(`Proyecto de Pages "${PAGES_PROJECT}" listo: ${url}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `url=${url}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(`prepare: ${error.message}`);
    process.exit(1);
  });
}
