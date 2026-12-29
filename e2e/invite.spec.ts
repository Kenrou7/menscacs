import { test, expect, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';

const unique = (prefix: string): string => `${prefix}${Math.random().toString(36).slice(2, 8)}`;

interface Seat {
  page: Page;
  context: BrowserContext;
  name: string;
}

/** Un navegador aparte que respeta el tamaño del proyecto; con `login` ya tiene sesión de prueba. */
async function newSeat(browser: Browser, info: TestInfo, prefix: string, login = true): Promise<Seat> {
  const { baseURL, viewport, isMobile, hasTouch } = info.project.use;
  const context = await browser.newContext({ baseURL, viewport, isMobile, hasTouch });
  const page = await context.newPage();
  const name = unique(prefix);
  if (login) {
    const response = await page.request.post('/api/auth/test-login', { data: { name } });
    expect(response.ok()).toBe(true);
  }
  return { page, context, name };
}

/** El creador arma una partida 3+2 con blancas y handicap por la pantalla; devuelve el id. */
async function createInvite(host: Seat): Promise<string> {
  const { page } = host;
  await page.goto('/play');
  await page.getByRole('button', { name: /^3\+2/ }).click();
  await expect(page.getByRole('button', { name: /^3\+2/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('radio', { name: 'Blancas' }).check();
  await page.getByRole('checkbox', { name: 'Usar handicap de tiempo' }).check();
  await expect(page.getByLabel('Porcentaje por escalón (%)')).toHaveValue('20');
  await expect(page.getByLabel('Puntos de Elo por escalón')).toHaveValue('200');
  await page.getByRole('button', { name: 'Crear partida' }).click();
  await expect(page).toHaveURL(/\/challenge\/[\w-]+$/);
  const link = await page.getByLabel('Link de la invitación').inputValue();
  expect(link).toBe(page.url());
  return new URL(link).pathname.split('/').pop() ?? '';
}

test('el creador comparte el link y el invitado ve ritmo, color y tiempos antes de aceptar', async ({ browser }, info) => {
  const host = await newSeat(browser, info, 'crea');
  const guest = await newSeat(browser, info, 'invita');
  const id = await createInvite(host);
  await expect(host.page.getByText('Esperando que alguien acepte')).toBeVisible();

  await guest.page.goto(`/challenge/${id}`);
  await expect(guest.page.getByText('3+2 · Blitz')).toBeVisible();
  await expect(guest.page.getByText('Negras')).toBeVisible();
  // El nombre del creador figura en su fila y en la de su tiempo.
  await expect(guest.page.getByText(host.name).first()).toBeVisible();
  // Los dos con Elo 1200: el handicap no cambia el tiempo.
  await expect(guest.page.getByTestId('time-you')).toHaveText('3:00');
  await expect(guest.page.getByTestId('time-creator')).toHaveText('3:00');
  await expect(guest.page.getByText('20% cada 200 puntos de Elo')).toBeVisible();

  await guest.page.getByRole('button', { name: 'Aceptar y jugar' }).click();
  await expect(guest.page).toHaveURL(new RegExp(`/game/${id}$`));
  await expect(host.page).toHaveURL(new RegExp(`/game/${id}$`));

  // Una tercera persona ya no puede aceptar y solo puede mirar.
  const late = await newSeat(browser, info, 'tarde');
  await late.page.goto(`/challenge/${id}`);
  await expect(late.page.getByRole('heading', { name: 'Esta invitación ya fue aceptada' })).toBeVisible();
  await expect(late.page.getByRole('link', { name: 'Mirar la partida' })).toBeVisible();
  for (const seat of [host, guest, late]) await seat.context.close();
});

test('sin sesión, después de ingresar se vuelve a la invitación', async ({ browser }, info) => {
  const host = await newSeat(browser, info, 'crea');
  const guest = await newSeat(browser, info, 'invita', false);
  const id = await createInvite(host);

  await guest.page.goto(`/challenge/${id}`);
  await expect(guest.page.getByText('3+2 · Blitz')).toBeVisible();
  await guest.page.getByRole('link', { name: 'Ingresá para aceptar' }).click();
  await expect(guest.page).toHaveURL(/\/login\?next=/);
  await guest.page.getByLabel('Nombre de usuario (opcional)').fill(guest.name);
  await guest.page.getByRole('button', { name: 'Entrar como usuario de prueba' }).click();
  await expect(guest.page).toHaveURL(new RegExp(`/challenge/${id}$`));
  await expect(guest.page.getByRole('button', { name: 'Aceptar y jugar' })).toBeVisible();
  for (const seat of [host, guest]) await seat.context.close();
});

test('si dos personas aceptan a la vez, una sola entra', async ({ browser }, info) => {
  const host = await newSeat(browser, info, 'crea');
  const one = await newSeat(browser, info, 'uno');
  const two = await newSeat(browser, info, 'dos');
  const created = await host.page.request.post('/api/games', {
    data: { timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 }, color: 'white', handicap: null },
  });
  expect(created.ok()).toBe(true);
  const { id } = (await created.json()) as { id: string };

  const responses = await Promise.all([one, two].map((seat) => seat.page.request.post(`/api/games/${id}/join`)));
  expect(responses.map((response) => response.status()).sort()).toEqual([200, 409]);
  for (const seat of [host, one, two]) await seat.context.close();
});
