import { test, expect } from '@playwright/test';

const DARK_BG = 'rgb(22, 22, 20)';
const LIGHT_BG = 'rgb(247, 247, 245)';

const bodyBackground = (page: import('@playwright/test').Page): Promise<string> =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test('la preferencia guardada "oscuro" se aplica desde la primera carga', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('menscacs.theme', 'dark'));
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await bodyBackground(page)).toBe(DARK_BG);
});

test('con "sistema" sigue el esquema del sistema', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(await bodyBackground(page)).toBe(LIGHT_BG);
});

test('cambiar el tema en configuración aplica al instante y persiste', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/settings');
  await page.getByRole('radio', { name: 'Oscuro' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await bodyBackground(page)).toBe(DARK_BG);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('radio', { name: 'Oscuro' })).toBeChecked();

  await page.getByRole('radio', { name: 'Sistema' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
