import { test, expect } from '@playwright/test';

test.use({ locale: 'en-US' });

test('el idioma por defecto es español aunque el navegador esté en inglés', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('link', { name: 'Jugar' }).first()).toBeVisible();
});

test('cambiar a inglés en configuración traduce sin recargar y persiste', async ({ page }) => {
  await page.goto('/settings');
  await page.evaluate(() => {
    (window as unknown as { __marca: boolean }).__marca = true;
  });
  await page.getByRole('radio', { name: 'English' }).check();

  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const sinRecarga = await page.evaluate(() => (window as unknown as { __marca?: boolean }).__marca === true);
  expect(sinRecarga).toBe(true);

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});
