import { test, expect } from '@playwright/test';
import { newSeat } from './seats';

test('el perfil muestra el Elo declarado y el historial, con filtros y link a la partida', async ({ browser }, info) => {
  const white = await newSeat(browser, info, 'blancas');
  const black = await newSeat(browser, info, 'negras');
  const guest = await newSeat(browser, info, 'invitado', false);

  const created = await white.page.request.post('/api/games', {
    data: { timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 }, color: 'white', handicap: null },
  });
  expect(created.ok()).toBe(true);
  const { id } = (await created.json()) as { id: string };
  expect((await black.page.request.post(`/api/games/${id}/join`)).ok()).toBe(true);

  // Las blancas abandonan: pierden ellas y ganan las negras.
  await white.page.goto(`/game/${id}`);
  await white.page.getByRole('button', { name: 'Abandonar' }).click();
  await white.page.getByRole('dialog').getByRole('button', { name: 'Sí, abandonar' }).click();
  await expect(white.page.getByTestId('analysis-link')).toBeVisible();

  // Sin cuenta, el perfil de quien ganó: Elo sin cargar y una partida ganada.
  await guest.page.goto(`/player/${black.name.toUpperCase()}`);
  await expect(guest.page.getByRole('heading', { level: 1 })).toHaveText(black.name);
  await expect(guest.page.getByTestId('player-elo-blitz')).toContainText('1200');
  await expect(guest.page.getByTestId('player-elo-blitz')).toContainText('sin cargar');
  const guestRow = guest.page.getByTestId('player-game');
  await expect(guestRow).toHaveCount(1);
  await expect(guestRow).toContainText('Ganó');
  await expect(guestRow).toContainText('Ganan las negras por abandono');
  await expect(guestRow).toContainText(white.name);
  await expect(guestRow).toContainText('Jugó con negras');
  await expect(guestRow).toContainText('5+0');

  // Quien abandonó ve la partida como perdida y puede filtrar.
  const page = white.page;
  await page.goto(`/player/${white.name}`);
  const rows = page.getByTestId('player-game');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Perdió');

  await page.getByLabel('Resultado').selectOption({ label: 'Ganadas' });
  await expect(rows).toHaveCount(0);
  await expect(page.getByText('No hay partidas con estos filtros.')).toBeVisible();
  await page.getByLabel('Resultado').selectOption({ label: 'Perdidas' });
  await expect(rows).toHaveCount(1);
  await page.getByLabel('Categoría').selectOption({ label: 'Bala' });
  await expect(rows).toHaveCount(0);
  await page.getByLabel('Categoría').selectOption({ label: 'Blitz' });
  await expect(rows).toHaveCount(1);

  // La partida lleva a su revisión.
  await rows.first().getByRole('link', { name: /Ver la partida contra/ }).click();
  await expect(page).toHaveURL(new RegExp(`/game/${id}$`));

  for (const seat of [white, black, guest]) await seat.context.close();
});

test('un jugador que no existe muestra el aviso', async ({ page }) => {
  await page.goto('/player/no-existe-nunca');
  await expect(page.getByRole('heading', { name: 'No existe ese jugador' })).toBeVisible();
});
