# Menscacs

Plataforma sencilla para jugar ajedrez online: partidas con reloj o por correspondencia, torneos y análisis de partidas.

Especificaciones y convenciones: [AGENTS.md](AGENTS.md). Publicación en Cloudflare: [docs/DEPLOY.md](docs/DEPLOY.md).

## Desarrollo

Requiere Node 22 o superior.

```sh
npm install        # instala todo el monorepo
npm run check      # lint + tipos + tests + control de nombre
npm run build      # arma la web y el worker
npm run e2e        # Playwright (desktop y celular); la primera vez: npx playwright install chromium
```

Para trabajar en local, en dos terminales:

```sh
npm run dev -w @menscacs/worker   # API en http://localhost:8787
npm run dev -w @menscacs/web      # web en http://localhost:5173 (proxy de /api al worker)
```

## Créditos

Piezas de ajedrez: juego "Cburnett" de Colin M.L. Burnett (Wikimedia Commons), bajo licencia BSD 3-clause. Ver `apps/web/public/pieces/LICENSE.md`.
