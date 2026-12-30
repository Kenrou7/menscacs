import { test, expect, type Page } from '@playwright/test';

// La D1 local persiste entre corridas: los nombres llevan un sufijo aleatorio (hasta 20 caracteres).
const unique = (prefix: string): string => `${prefix}${Math.random().toString(36).slice(2, 10)}`;

/** En celular el menú está plegado: lo abre si hace falta. */
async function openMenu(page: Page): Promise<void> {
  const menu = page.getByRole('button', { name: 'Menú' });
  if ((await menu.isVisible()) && (await menu.getAttribute('aria-expanded')) === 'false') await menu.click();
}

test('ingreso de prueba, elegir nombre (ocupado y libre) y salir', async ({ page }) => {
  const taken = unique('ocupado');
  const mine = unique('jugador');

  // Otro usuario ya tiene el nombre (alta por API, con otra sesión).
  const other = await page.request.post('/api/auth/test-login', { data: { name: taken } });
  expect(other.ok()).toBe(true);
  await page.context().clearCookies();

  await page.goto('/login');
  await expect(page.getByRole('link', { name: 'Ingresar con Google' })).toHaveCount(0);
  await expect(page.getByText('El ingreso con Google todavía no está configurado')).toBeVisible();
  await page.getByRole('button', { name: 'Entrar como usuario de prueba' }).click();

  await expect(page).toHaveURL(/\/onboarding$/);
  await openMenu(page);
  await expect(page.getByRole('link', { name: 'Elegí tu nombre' })).toBeVisible();

  await page.getByLabel('Nombre de usuario').fill(taken.toUpperCase());
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('alert')).toContainText('ya está en uso');

  await page.getByLabel('Nombre de usuario').fill('a b');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('alert')).toContainText('no es válido');

  await page.getByLabel('Nombre de usuario').fill(mine);
  await page.getByLabel('Blitz').fill('1750');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page).toHaveURL(/\/$/);

  await openMenu(page);
  const nav = page.getByRole('navigation', { name: 'Principal' });
  await expect(nav.getByText(mine, { exact: true })).toBeVisible();
  const me = await (await page.request.get('/api/auth/me')).json();
  expect(me.user.elo).toMatchObject({ blitz: 1750, bullet: 1200 });
  expect(JSON.stringify(me)).not.toContain('@');

  // El nombre del menú lleva al perfil propio.
  await nav.getByRole('link', { name: mine, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/player/${mine}$`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(mine);
  await openMenu(page);
  await expect(nav.getByRole('link', { name: mine, exact: true })).toHaveAttribute('aria-current', 'page');

  await nav.getByRole('button', { name: 'Salir' }).click();
  await openMenu(page);
  await expect(nav.getByRole('link', { name: 'Ingresar' })).toBeVisible();
  await expect(nav.getByText(mine, { exact: true })).toHaveCount(0);
  expect((await (await page.request.get('/api/auth/me')).json()).user).toBeNull();
});

test('el ingreso de prueba con nombre libre entra directo y no hay otro ingreso sin sesión', async ({ page }) => {
  const name = unique('directo');
  await page.goto('/login');
  await page.getByLabel('Nombre de usuario (opcional)').fill(name);
  await page.getByRole('button', { name: 'Entrar como usuario de prueba' }).click();
  await expect(page).toHaveURL(/\/$/);
  await openMenu(page);
  await expect(page.getByRole('navigation', { name: 'Principal' }).getByText(name, { exact: true })).toBeVisible();

  await page.goto('/onboarding');
  await expect(page.getByText(`Ya elegiste tu nombre de usuario: ${name}`)).toBeVisible();
});
