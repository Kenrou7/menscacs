import { test, expect } from '@playwright/test';

// La D1 local persiste entre corridas: los nombres llevan un sufijo aleatorio (hasta 20 caracteres).
const unique = (prefix: string): string => `${prefix}${Math.random().toString(36).slice(2, 10)}`;

test('sin cuenta: tema, idioma y sonido se cambian y se guardan en el navegador', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/settings');
  await expect(page.getByText('se guardan solo en este navegador')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ingresar' }).last()).toBeVisible();

  await page.getByRole('radio', { name: 'Oscuro' }).check();
  await page.getByRole('radio', { name: 'English' }).check();
  const sound = page.getByRole('checkbox', { name: 'Game sounds' });
  await expect(sound).toBeChecked();
  await sound.uncheck();

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Game sounds' })).not.toBeChecked();
});

test('con cuenta: carga y borra el Elo, y las preferencias siguen al usuario a otro navegador', async ({
  page,
  browser,
}) => {
  const name = unique('config');
  await page.emulateMedia({ colorScheme: 'light' });
  const login = await page.request.post('/api/auth/test-login', { data: { name } });
  expect(login.ok()).toBe(true);

  await page.goto('/settings');
  const blitz = page.getByRole('spinbutton', { name: 'Blitz' });
  await expect(blitz).toHaveValue('');
  await blitz.fill('1750');
  await page.getByRole('button', { name: 'Guardar Elo' }).click();
  await expect(page.getByRole('status')).toHaveText('Elo guardado.');
  let me = await (await page.request.get('/api/auth/me')).json();
  expect(me.user.elo.blitz).toBe(1750);
  expect(me.user.declaredElo).toEqual({ blitz: 1750 });

  await page.getByRole('button', { name: 'Borrar el Elo de Blitz' }).click();
  await expect(blitz).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Borrar el Elo de Blitz' })).toHaveCount(0);
  me = await (await page.request.get('/api/auth/me')).json();
  expect(me.user.elo.blitz).toBe(1200);
  expect(me.user.declaredElo).toEqual({});

  await blitz.fill('99');
  await page.getByRole('button', { name: 'Guardar Elo' }).click();
  await expect(page.getByRole('alert')).toContainText('entre 100 y 3500');

  // El tema se guarda en la cuenta...
  await page.getByRole('radio', { name: 'Oscuro' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect
    .poll(async () => (await (await page.request.get('/api/auth/me')).json()).user.preferences.theme)
    .toBe('dark');

  // ...y otro navegador (contexto nuevo, sin localStorage) con la misma sesión lo aplica.
  const other = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    colorScheme: 'light',
    viewport: test.info().project.use.viewport,
  });
  await other.addCookies(await page.context().cookies());
  const otherPage = await other.newPage();
  await otherPage.goto('/');
  await expect(otherPage.locator('html')).toHaveAttribute('data-theme', 'dark');
  await other.close();
});

test('borrar la cuenta pide confirmación, cierra la sesión y deja libre el nombre', async ({ page }) => {
  const name = unique('borrar');
  const login = await page.request.post('/api/auth/test-login', { data: { name } });
  expect(login.ok()).toBe(true);

  await page.goto('/settings');
  await page.getByRole('button', { name: 'Borrar mi cuenta' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('No se puede deshacer');

  // Cancelar no borra nada.
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
  expect((await (await page.request.get('/api/auth/me')).json()).user.username).toBe(name);

  await page.getByRole('button', { name: 'Borrar mi cuenta' }).click();
  await dialog.getByRole('button', { name: 'Sí, borrar mi cuenta' }).click();
  await expect(page).toHaveURL('/');
  expect((await (await page.request.get('/api/auth/me')).json()).user).toBeNull();
  expect((await page.request.get(`/api/players/${name}`)).status()).toBe(404);
});

test('la página de privacidad explica qué se guarda y cómo borrar la cuenta', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Privacidad' })).toBeVisible();
  await expect(page.getByText('No usamos cookies de terceros, publicidad ni rastreo.')).toBeVisible();
  await expect(page.getByText('No se puede deshacer.')).toBeVisible();
});
