import { defineConfig, devices } from '@playwright/test';

// Los puertos se pueden cambiar por entorno (por ejemplo si hay otro proyecto corriendo en los de siempre).
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4173);
const API_PORT = Number(process.env.E2E_API_PORT ?? 8787);
const INSPECTOR_PORT = Number(process.env.E2E_INSPECTOR_PORT ?? 9229);

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['html', { open: 'never' }], ['list']] : 'list',
  use: { baseURL: `http://localhost:${WEB_PORT}`, trace: 'retain-on-failure' },
  webServer: [
    {
      // Worker local (APP_ENV=local, con el ingreso de prueba) sobre una D1 local; no necesita cuenta de Cloudflare.
      command: `npm run migrate:local -w @menscacs/worker && npm run dev -w @menscacs/worker -- --port ${API_PORT} --inspector-port ${INSPECTOR_PORT}`,
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // El preview de la web proxea /api al Worker local.
      command: `npm run build -w @menscacs/web && npm run preview -w @menscacs/web -- --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    {
      name: 'mobile',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 360, height: 740 },
        isMobile: true,
        hasTouch: true,
      },
    },
    { name: 'desktop-webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } } },
    {
      // Base de iPhone (WebKit con isMobile y toque) con el ancho mínimo que soportamos.
      name: 'mobile-webkit',
      use: { ...devices['iPhone 12'], viewport: { width: 360, height: 740 } },
    },
  ],
});
