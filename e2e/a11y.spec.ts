import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { en } from '../apps/web/src/i18n/en';
import { es } from '../apps/web/src/i18n/es';
import { newSeat, type Seat } from './seats';

/**
 * Repaso de cada pantalla: accesibilidad automática (axe, WCAG 2 A/AA), sin desborde horizontal
 * y sin claves de traducción a la vista, en los dos temas y en los dos idiomas.
 */

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const COMBOS = [
  { theme: 'light', locale: 'es' },
  { theme: 'dark', locale: 'es' },
  { theme: 'light', locale: 'en' },
] as const;

// En cada casilla las coordenadas visibles (a-h, 1-8) están aria-hidden y el nombre accesible ya incluye
// la casilla completa ("a8, torre negra"), pero axe no ignora el texto oculto y lo marca como si no estuviera en el nombre.
// Es un falso positivo de esta regla (WCAG 2.5.3); se apaga solo ella.
const DISABLED_RULES = ['label-content-name-mismatch'];

const CLOCK = { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 };

interface Screen {
  /** Página lista para revisar (ya navegada) y qué cerrar al terminar. */
  open: (browser: Browser, info: TestInfo) => Promise<{ page: Page; close: () => Promise<void> }>;
}

/** Sin sesión o con ella, una sola página. */
function single(path: (seat: Seat) => string, login: boolean, prepare?: (seat: Seat) => Promise<string | void>): Screen {
  return {
    open: async (browser, info) => {
      const seat = await newSeat(browser, info, 'revisor', login);
      const prepared = prepare ? await prepare(seat) : undefined;
      await seat.page.goto(typeof prepared === 'string' ? prepared : path(seat));
      return { page: seat.page, close: () => seat.context.close() };
    },
  };
}

const square = (page: Page, name: string) => page.locator(`[data-square="${name}"]`);

async function play(mover: Seat, other: Seat, from: string, to: string): Promise<void> {
  await square(mover.page, from).click();
  await square(mover.page, to).click();
  await expect(square(other.page, from)).not.toHaveAttribute('data-piece', /.+/);
}

/** Dos jugadores con una partida 5+0 empezada y dos jugadas hechas; opcionalmente terminada por abandono. */
function table(finish: boolean, target: (id: string) => string): Screen {
  return {
    open: async (browser, info) => {
      const white = await newSeat(browser, info, 'blancas');
      const black = await newSeat(browser, info, 'negras');
      const created = await white.page.request.post('/api/games', { data: { timeControl: CLOCK, color: 'white', handicap: null } });
      expect(created.ok()).toBe(true);
      const { id } = (await created.json()) as { id: string };
      expect((await black.page.request.post(`/api/games/${id}/join`)).ok()).toBe(true);
      await white.page.goto(`/game/${id}`);
      await black.page.goto(`/game/${id}`);
      await play(white, black, 'e2', 'e4');
      await play(black, white, 'e7', 'e5');
      if (finish) {
        await white.page.getByRole('button', { name: 'Abandonar' }).click();
        await white.page.getByRole('dialog').getByRole('button', { name: 'Sí, abandonar' }).click();
        await expect(white.page.getByTestId('game-status')).toHaveText('Ganan las negras por abandono');
      }
      await white.page.goto(target(id));
      return {
        page: white.page,
        close: async () => {
          await white.context.close();
          await black.context.close();
        },
      };
    },
  };
}

const SCREENS: Record<string, Screen> = {
  inicio: single(() => '/', false),
  jugar: single(() => '/play', false),
  'jugar con sesión': single(() => '/play', true),
  ingreso: single(() => '/login', false),
  'tablero libre': single(() => '/board', false),
  torneos: single(() => '/tournaments', false),
  'torneo nuevo': single(() => '/tournaments/new', true),
  torneo: single(() => '/', true, async ({ page }) => {
    const created = await page.request.post('/api/tournaments', {
      data: { name: 'Copa de revisión', system: 'swiss', rounds: 3, timeControl: CLOCK, breakMinutes: 1, handicap: null },
    });
    expect(created.ok()).toBe(true);
    return `/tournaments/${((await created.json()) as { id: string }).id}`;
  }),
  configuración: single(() => '/settings', true),
  privacidad: single(() => '/privacy', false),
  perfil: single(() => '/', true, async ({ page, name }) => {
    await page.request.get('/api/auth/me');
    return `/player/${name}`;
  }),
  desafío: single(() => '/', true, async ({ page }) => {
    const created = await page.request.post('/api/games', { data: { timeControl: CLOCK, color: 'white', handicap: null } });
    expect(created.ok()).toBe(true);
    return `/challenge/${((await created.json()) as { id: string }).id}`;
  }),
  partida: table(false, (id) => `/game/${id}`),
  'partida terminada': table(true, (id) => `/game/${id}`),
  análisis: table(true, (id) => `/game/${id}/analysis`),
};

/** Textos que nunca deberían verse: una clave de traducción cruda, un `{parámetro}` sin reemplazar o `undefined`. */
function leakedText(text: string): string[] {
  const keys = new Set([...Object.keys(es), ...Object.keys(en)]);
  const leaks = [...keys].filter((key) => text.includes(key));
  const placeholders = text.match(/\{[a-zA-Z]+\}/g) ?? [];
  const undef = /\bundefined\b/.test(text) ? ['undefined'] : [];
  return [...leaks, ...placeholders, ...undef];
}

async function applyPreferences(page: Page, theme: string, locale: string): Promise<void> {
  await page.evaluate(
    ([themeValue, localeValue]) => {
      window.localStorage.setItem('menscacs.theme', themeValue ?? 'light');
      window.localStorage.setItem('menscacs.locale', localeValue ?? 'es');
    },
    [theme, locale],
  );
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.locator('main')).toBeVisible();
  // La web carga datos al montar y las partidas mantienen un WebSocket abierto (no hay 'networkidle'): se espera un momento.
  await page.waitForTimeout(800);
}

for (const [name, screen] of Object.entries(SCREENS)) {
  test(`${name}: accesibilidad, desborde y textos`, async ({ browser }, info) => {
    test.setTimeout(120_000);
    const { page, close } = await screen.open(browser, info);
    try {
      for (const { theme, locale } of COMBOS) {
        const label = `${theme}/${locale}`;
        await applyPreferences(page, theme, locale);

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${label}: la página se desborda ${overflow}px en horizontal`).toBeLessThanOrEqual(0);

        const leaks = leakedText(await page.locator('body').innerText());
        expect(leaks, `${label}: textos sin traducir`).toEqual([]);

        const { violations } = await new AxeBuilder({ page }).withTags(TAGS).disableRules(DISABLED_RULES).analyze();
        const summary = violations.map(
          (violation) =>
            `${violation.id} (${violation.impact}): ${violation.help}\n` +
            violation.nodes.map((node) => `  ${node.target.join(' ')}\n  ${node.failureSummary ?? ''}`).join('\n'),
        );
        expect(summary, `${label}: violaciones de accesibilidad`).toEqual([]);
      }
    } finally {
      await close();
    }
  });
}
