import { test, expect, type Page } from '@playwright/test';
import { newSeat } from './seats';

const square = (page: Page, name: string) => page.locator(`[data-square="${name}"]`);

test('un espectador sin cuenta mira la partida en vivo y no puede actuar', async ({ browser }, info) => {
  const white = await newSeat(browser, info, 'blancas');
  const black = await newSeat(browser, info, 'negras');
  const watcher = await newSeat(browser, info, 'mira', false);

  // Quien mira ya está en la portada cuando la partida empieza: la lista se completa sola.
  await watcher.page.goto('/');
  const row = watcher.page.getByTestId('live-game').filter({ hasText: white.name });
  await expect(row).toHaveCount(0);

  const created = await white.page.request.post('/api/games', {
    data: { timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 }, color: 'white', handicap: null },
  });
  expect(created.ok()).toBe(true);
  const { id } = (await created.json()) as { id: string };
  expect((await black.page.request.post(`/api/games/${id}/join`)).ok()).toBe(true);

  await expect(row).toBeVisible();
  await expect(row).toContainText(black.name);
  await expect(row).toContainText('5+0');
  await row.getByRole('link', { name: `Mirar la partida de ${white.name} contra ${black.name}` }).click();
  await expect(watcher.page).toHaveURL(new RegExp(`/game/${id}$`));

  await expect(watcher.page.getByTestId('spectator-notice')).toBeVisible();
  await expect(watcher.page.getByRole('button', { name: 'Abandonar' })).toHaveCount(0);
  await expect(watcher.page.getByTestId('analysis-link')).toHaveCount(0);

  await white.page.goto(`/game/${id}`);
  await black.page.goto(`/game/${id}`);
  await expect(white.page.getByTestId('spectator-notice')).toHaveCount(0);
  await square(white.page, 'e2').click();
  await square(white.page, 'e4').click();
  await expect(square(watcher.page, 'e4')).toHaveAttribute('data-piece', /.+/);

  // Tocar las piezas no hace nada: no hay jugada ni error, y tampoco aparece el análisis.
  await square(watcher.page, 'd7').click();
  await square(watcher.page, 'd5').click();
  await expect(square(watcher.page, 'd5')).not.toHaveAttribute('data-piece', /.+/);
  await expect(square(black.page, 'd5')).not.toHaveAttribute('data-piece', /.+/);
  await expect(watcher.page.getByTestId('game-error')).toHaveCount(0);
  await expect(watcher.page.getByTestId('analysis-link')).toHaveCount(0);
  await expect(white.page.getByTestId('analysis-link')).toHaveCount(0);

  await black.page.getByRole('button', { name: 'Abandonar' }).click();
  await black.page.getByRole('dialog').getByRole('button', { name: 'Sí, abandonar' }).click();
  for (const seat of [watcher, white, black]) {
    await expect(seat.page.getByTestId('analysis-link')).toBeVisible();
  }
  await expect(watcher.page.getByTestId('spectator-notice')).toHaveCount(0);

  // Terminada, ya no figura en la lista de la portada.
  await watcher.page.goto('/');
  await expect(watcher.page.getByTestId('live-game').filter({ hasText: white.name })).toHaveCount(0);
  for (const seat of [white, black, watcher]) await seat.context.close();
});
