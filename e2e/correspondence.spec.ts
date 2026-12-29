import { test, expect, type Page } from '@playwright/test';
import { newSeat } from './seats';

const square = (page: Page, name: string) => page.locator(`[data-square="${name}"]`);

test('por correspondencia: se confirma la jugada antes de enviarla y el rival ve que le toca en la portada', async ({
  browser,
}, info) => {
  const white = await newSeat(browser, info, 'blancas');
  const black = await newSeat(browser, info, 'negras');

  // Blancas crea la partida por la pantalla: por correspondencia, 3 días por jugada, con su link.
  await white.page.goto('/play');
  await white.page.getByRole('button', { name: 'Por correspondencia' }).click();
  await expect(white.page.getByRole('button', { name: '3 días por jugada' })).toHaveAttribute('aria-pressed', 'true');
  await expect(white.page.getByLabel('Porcentaje por escalón (%)')).toHaveCount(0);
  await white.page.getByRole('radio', { name: 'Blancas' }).check();
  await white.page.getByRole('button', { name: 'Crear partida' }).click();
  await expect(white.page).toHaveURL(/\/challenge\/[\w-]+$/);
  const id = new URL(white.page.url()).pathname.split('/').pop() ?? '';

  // Negras ve los días por jugada (no el tiempo de cada uno) y acepta.
  await black.page.goto(`/challenge/${id}`);
  await expect(black.page.getByText('3 días por jugada')).toBeVisible();
  await expect(black.page.getByTestId('time-you')).toHaveCount(0);
  await black.page.getByRole('button', { name: 'Aceptar y jugar' }).click();
  await expect(black.page).toHaveURL(new RegExp(`/game/${id}$`));
  await expect(white.page).toHaveURL(new RegExp(`/game/${id}$`));

  // Sin relojes: a quien le toca, el plazo; y ninguna cuenta regresiva de primera jugada.
  await expect(white.page.getByTestId('deadline-white')).toContainText('2 d 23 h');
  await expect(white.page.getByTestId('clock-white')).toHaveCount(0);
  await expect(white.page.getByTestId('first-move-notice')).toHaveCount(0);

  // La jugada elegida no se envía hasta confirmarla; cancelar vuelve a la posición real.
  await square(white.page, 'e2').click();
  await square(white.page, 'e4').click();
  await expect(white.page.getByTestId('move-confirm')).toBeVisible();
  await expect(square(white.page, 'e4')).toHaveAttribute('data-piece', /.+/);
  await expect(square(black.page, 'e4')).not.toHaveAttribute('data-piece', /.+/);
  await white.page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(white.page.getByTestId('move-confirm')).toHaveCount(0);
  await expect(square(white.page, 'e4')).not.toHaveAttribute('data-piece', /.+/);

  await square(white.page, 'e2').click();
  await square(white.page, 'e4').click();
  await white.page.getByRole('button', { name: 'Confirmar jugada' }).click();
  await expect(square(black.page, 'e4')).toHaveAttribute('data-piece', /.+/);
  await expect(black.page.getByTestId('game-status')).toHaveText('Te toca.');

  // En la portada de negras, la partida figura como "Te toca" con lo que queda del plazo.
  await black.page.goto('/');
  const row = black.page.getByTestId('correspondence-game');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(white.name);
  await expect(row.getByTestId('correspondence-turn')).toHaveText('Te toca');
  await expect(row).toContainText('Queda: 2 d 23 h');

  // En la de blancas le toca al rival; y la partida no figura en la lista de en curso.
  await white.page.goto('/');
  await expect(white.page.getByTestId('correspondence-turn')).toHaveText('Le toca al rival');
  // Otras pruebas corren a la vez con partidas en curso: se mira solo esta.
  await expect(white.page.locator(`[data-testid="live-game"] a[href="/game/${id}"]`)).toHaveCount(0);

  for (const seat of [white, black]) await seat.context.close();
});

test('por correspondencia en curso se abre el tablero de análisis aparte y no se guarda', async ({ browser }, info) => {
  const white = await newSeat(browser, info, 'blancas');
  const black = await newSeat(browser, info, 'negras');
  const created = await white.page.request.post('/api/games', {
    data: { timeControl: { kind: 'correspondence', daysPerMove: 3 }, color: 'white', handicap: null },
  });
  expect(created.ok()).toBe(true);
  const { id } = (await created.json()) as { id: string };
  expect((await black.page.request.post(`/api/games/${id}/join`)).ok()).toBe(true);

  await white.page.goto(`/game/${id}`);
  const link = white.page.getByTestId('analysis-link');
  await expect(link).toHaveText('Abrir tablero de análisis');
  await expect(link).toHaveAttribute('target', '_blank');
  const [aside] = await Promise.all([white.context.waitForEvent('page'), link.click()]);
  await expect(aside).toHaveURL(new RegExp(`/game/${id}/analysis$`));
  await expect(aside.getByTestId('analysis-save-ongoing')).toHaveText('El análisis de una partida en curso no se guarda.');

  // Lo que se mueve ahí no llega a la partida.
  await square(aside, 'e2').click();
  await square(aside, 'e4').click();
  await expect(square(aside, 'e4')).toHaveAttribute('data-piece', /.+/);
  await white.page.reload();
  await expect(square(white.page, 'e4')).not.toHaveAttribute('data-piece', /.+/);

  // Con reloj, en cambio, no se puede analizar mientras se juega.
  const clock = await white.page.request.post('/api/games', {
    data: { timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 }, color: 'white', handicap: null },
  });
  const { id: clockId } = (await clock.json()) as { id: string };
  await black.page.request.post(`/api/games/${clockId}/join`);
  await white.page.goto(`/game/${clockId}/analysis`);
  await expect(white.page.getByTestId('analysis-unavailable')).toBeVisible();

  for (const seat of [white, black]) await seat.context.close();
});
