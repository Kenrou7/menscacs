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

## Ingreso con Google

El ingreso es solo con Google (OAuth 2.0 con PKCE). Sin las credenciales todo anda, pero el botón de ingreso queda deshabilitado y `/api/auth/me` informa `googleEnabled: false`.

### Crear las credenciales

1. En https://console.cloud.google.com crear un proyecto (por ejemplo `menscacs`).
2. APIs y servicios, Pantalla de consentimiento de OAuth: tipo **Externo**, nombre de la app y mail de contacto. Permisos (scopes): solo `openid`, `email` y `profile`. Mientras esté en modo "Prueba", agregar como usuarios de prueba a quienes tengan que ingresar; para abrirlo a todos, publicar la app.
3. Credenciales, Crear credenciales, ID de cliente de OAuth, tipo **Aplicación web**.
4. **Orígenes autorizados de JavaScript**:
   - `https://menscacs.pages.dev`
   - `https://dev.menscacs.pages.dev`
   - `http://localhost:5173`
5. **URI de redireccionamiento autorizados** (tienen que coincidir exactos):
   - `https://menscacs.pages.dev/api/auth/google/callback`
   - `https://dev.menscacs.pages.dev/api/auth/google/callback`
   - `http://localhost:5173/api/auth/google/callback`
6. Guardar el ID de cliente y el secreto.

El Worker arma la URI de retorno con el origen de la request, que es el público porque la Pages Function reenvía la request original (y en local, el proxy de Vite no cambia el `Host`).

### Cargar los secrets

- **Producción y dev:** en GitHub, Settings, Secrets and variables, Actions, agregar `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`. El deploy los pasa al Worker de cada entorno con `wrangler secret put` (si faltan, avisa con un `::warning::` y sigue sin ingreso con Google). Los dos entornos usan las mismas credenciales, porque las tres URIs ya están autorizadas.
- **Local:** copiar `apps/worker/.dev.vars.example` a `apps/worker/.dev.vars` (está en `.gitignore`) y completar las dos variables. Después `npm run migrate:local -w @menscacs/worker`, `npm run dev -w @menscacs/worker` y, en otra terminal, `npm run dev -w @menscacs/web`; se entra por http://localhost:5173.

### Ingreso de prueba

`POST /api/auth/test-login` crea un usuario sin pasar por Google y solo existe cuando `APP_ENV` vale `local`: lo fija `npm run dev -w @menscacs/worker` (`wrangler dev --var APP_ENV:local`) y los e2e de CI. En `wrangler.toml` `APP_ENV` es `production` o `dev`, nunca `local`, y un test lo controla; en dev y producción esa ruta responde 404 como cualquier otra inexistente.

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
