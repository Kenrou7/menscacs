import { test, expect } from '@playwright/test';

const PAGES = ['/', '/play', '/tournaments', '/settings', '/login', '/privacy', '/inexistente'];

test('en computadora los links de navegación están visibles; en celular, tras el menú', async ({ page }, info) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Principal' });
  const menu = page.getByRole('button', { name: 'Menú' });

  if (info.project.name.startsWith('mobile')) {
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toBeHidden();
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await nav.getByRole('link', { name: 'Torneos' }).click();
    await expect(page).toHaveURL(/\/tournaments$/);
    await expect(nav).toBeHidden();
  } else {
    await expect(menu).toBeHidden();
    await nav.getByRole('link', { name: 'Torneos' }).click();
    await expect(page).toHaveURL(/\/tournaments$/);
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Torneos' })).toBeFocused();
  if (info.project.name.startsWith('mobile')) await menu.click();
  await expect(nav.getByRole('link', { name: 'Torneos' })).toHaveAttribute('aria-current', 'page');
});

test('Escape cierra el menú en celular', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('mobile'), 'solo hay menú desplegable en celular');
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menú' });
  await menu.click();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeFocused();
});

test('una ruta desconocida muestra la página 404', async ({ page }) => {
  await page.goto('/ruta/que/no/existe');
  await expect(page.getByRole('heading', { level: 1, name: 'No encontramos esta página' })).toBeVisible();
});

for (const path of PAGES) {
  test(`sin scroll horizontal en ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  });
}
