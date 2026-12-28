# Deploy a Cloudflare

Cada push publica solo, con `.github/workflows/deploy.yml`:

| Rama | Web | Worker | D1 |
|---|---|---|---|
| `main` | https://menscacs.pages.dev | `menscacs-api` | `menscacs` |
| `dev` | https://dev.menscacs.pages.dev | `menscacs-api-dev` | `menscacs-dev` |

Proyecto de Pages: `menscacs` (la rama `main` es producción; `dev` sale como preview con alias `dev`). Dev nunca toca la base de producción: usa su propio Worker y su propia D1.

## Cómo funciona

1. `npm run check` y `npm run build`.
2. `scripts/deploy/prepare.mjs --env dev|production`: busca la D1 por nombre (la crea si falta), reemplaza el `database_id` marcador de `apps/worker/wrangler.toml` en el checkout de CI (no se commitea), asegura el proyecto de Pages y calcula la URL pública.
3. Migraciones: `wrangler d1 migrations apply <base> --remote`, siempre antes de publicar.
4. `wrangler deploy` del Worker y `wrangler pages deploy` de la web.
5. `scripts/deploy/smoke.mjs <url> <entorno>`: portada, `/api/health` (con `ok`, `db` y el entorno esperado, que prueba que dev no usa la base de producción) y un WebSocket de eco en `/api/ws/echo`. Reintenta hasta 30 veces cada 10 s: en el primer deploy el DNS del subdominio nuevo tarda unos minutos.

La web y la API comparten origen: la Pages Function `apps/web/functions/api/[[path]].ts` reenvía `/api/*` (HTTP y WebSocket) al Worker por el service binding `API`. El Worker no tiene URL propia (`workers_dev = false`, sin rutas).

## Permisos del token de Cloudflare

Token de API con estos permisos:

- Cuenta, Workers Scripts: Edit
- Cuenta, D1: Edit
- Cuenta, Cloudflare Pages: Edit
- Cuenta, Account Settings: Read
- Usuario, User Details: Read (solo si wrangler lo pide)

## Secrets en GitHub

En el repo: Settings, Secrets and variables, Actions, New repository secret:

- `CLOUDFLARE_API_TOKEN`: el token de arriba.
- `CLOUDFLARE_ACCOUNT_ID`: el id de la cuenta (Workers y Pages, barra lateral derecha).

## Correrlo a mano

Con las dos variables exportadas (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`), por ejemplo para dev:

```sh
npm run build
node scripts/deploy/prepare.mjs --env dev        # modifica apps/worker/wrangler.toml; no lo commitees
cd apps/worker
npx wrangler d1 migrations apply menscacs-dev --remote --env dev
npx wrangler deploy --env dev
cd ../web
npx wrangler pages deploy --project-name menscacs --branch dev --commit-dirty=true
cd ../..
node scripts/deploy/smoke.mjs https://dev.menscacs.pages.dev dev
```

Para producción: `--env production`, base `menscacs`, sin `--env` en el Worker y `--branch main`.

## Migraciones

Solo se agregan archivos en `apps/worker/migrations/` (por ejemplo `npx wrangler d1 migrations create menscacs <nombre>` desde `apps/worker`). Nunca se edita una ya aplicada. Se aplican solas en el deploy.
