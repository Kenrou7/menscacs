import { test, expect, type Locator, type Page } from '@playwright/test';
import { newSeat, type Seat } from './seats';

const square = (page: Page, name: string) => page.locator(`[data-square="${name}"]`);

/** Mueve en la página de `mover` y espera a que `other` vea la jugada (la casilla de origen queda vacía). */
async function play(mover: Seat, other: Seat, from: string, to: string): Promise<void> {
  await square(mover.page, from).click();
  await square(mover.page, to).click();
  await expect(square(other.page, from)).not.toHaveAttribute('data-piece', /.+/);
}

/** Dedo sobre un contenedor: pointer events táctiles, que es lo que escucha la revisión. */
async function swipe(target: Locator, dx: number): Promise<void> {
  const common = { pointerType: 'touch', pointerId: 7, isPrimary: true, clientY: 300 };
  await target.dispatchEvent('pointerdown', { ...common, clientX: 200 });
  await target.dispatchEvent('pointerup', { ...common, clientX: 200 + dx });
}

async function newGame(white: Seat, black: Seat): Promise<string> {
  const created = await white.page.request.post('/api/games', {
    data: { timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 }, color: 'white', handicap: null },
  });
  expect(created.ok()).toBe(true);
  const { id } = (await created.json()) as { id: string };
  expect((await black.page.request.post(`/api/games/${id}/join`)).ok()).toBe(true);
  return id;
}

test('se revisa una partida terminada: jugadas, tiempos, resultado y PGN', async ({ browser }, info) => {
  const white = await newSeat(browser, info, 'blancas');
  const black = await newSeat(browser, info, 'negras');
  const id = await newGame(white, black);
  await white.page.goto(`/game/${id}`);
  await black.page.goto(`/game/${id}`);

  // Mate del pastor: 1.e4 e5 2.Qh5 Nc6 3.Bc4 Nf6 4.Qxf7#
  await play(white, black, 'e2', 'e4');
  await play(black, white, 'e7', 'e5');
  await play(white, black, 'd1', 'h5');
  await play(black, white, 'b8', 'c6');
  await play(white, black, 'f1', 'c4');
  await play(black, white, 'g8', 'f6');
  await square(white.page, 'h5').click();
  await square(white.page, 'f7').click();

  const link = white.page.getByTestId('analysis-link');
  await expect(link).toBeVisible();
  await link.click();
  await expect(white.page).toHaveURL(new RegExp(`/game/${id}/analysis$`));
  const page = white.page;

  await expect(page.getByTestId('analysis-result')).toHaveText('Ganan las blancas por jaque mate');
  await expect(page.getByTestId('analysis-rhythm')).toContainText('5+0');
  await expect(page.getByTestId('move-time')).toHaveCount(7);
  // Una fila por número de jugada: blancas a la izquierda y negras a la derecha.
  await expect(page.locator('.var-row:not(.var-head)')).toHaveCount(4);
  const [whiteBox, blackBox] = await Promise.all([
    page.locator('[data-ply="3"]').boundingBox(),
    page.locator('[data-ply="4"]').boundingBox(),
  ]);
  expect(Math.abs((whiteBox?.y ?? 0) - (blackBox?.y ?? 1))).toBeLessThan(2);
  expect(blackBox?.x ?? 0).toBeGreaterThan(whiteBox?.x ?? 0);
  // Quien jugó con blancas ve las blancas abajo, y arranca en la posición final.
  await expect(square(page, 'f7')).toHaveAttribute('data-piece', 'wQ');
  await expect(page.getByTestId('clock-white')).toBeVisible();

  // Botones.
  await page.getByRole('button', { name: 'Ir al inicio' }).click();
  await expect(square(page, 'e2')).toHaveAttribute('data-piece', 'wP');
  await expect(page.getByTestId('clock-white')).toHaveText('5:00');
  await page.getByRole('button', { name: 'Jugada siguiente' }).click();
  await expect(square(page, 'e4')).toHaveAttribute('data-piece', 'wP');
  await page.getByRole('button', { name: 'Jugada anterior' }).click();
  await expect(square(page, 'e4')).not.toHaveAttribute('data-piece', /.+/);
  await page.getByRole('button', { name: 'Ir a la última jugada' }).click();
  await expect(square(page, 'f7')).toHaveAttribute('data-piece', 'wQ');

  // Clic en una jugada: 2...Nc6.
  await page.locator('[data-ply="4"]').click();
  await expect(square(page, 'c6')).toHaveAttribute('data-piece', 'bN');
  await expect(square(page, 'f1')).toHaveAttribute('data-piece', 'wB');

  // Flechas del teclado.
  await page.keyboard.press('ArrowRight');
  await expect(square(page, 'c4')).toHaveAttribute('data-piece', 'wB');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(square(page, 'c6')).not.toHaveAttribute('data-piece', /.+/);
  await page.keyboard.press('Home');
  await expect(square(page, 'e2')).toHaveAttribute('data-piece', 'wP');
  await page.keyboard.press('End');
  await expect(square(page, 'f7')).toHaveAttribute('data-piece', 'wQ');

  // Gesto horizontal con el dedo: derecha retrocede, izquierda avanza.
  const area = page.locator('.analysis-swipe');
  await swipe(area, 90);
  await expect(square(page, 'f7')).toHaveAttribute('data-piece', 'bP');
  await swipe(area, -90);
  await expect(square(page, 'f7')).toHaveAttribute('data-piece', 'wQ');
  // Un gesto corto no mueve nada.
  await swipe(area, 10);
  await expect(square(page, 'f7')).toHaveAttribute('data-piece', 'wQ');

  // PGN.
  await page.getByText('Ver PGN').click();
  const text = page.getByTestId('pgn-text');
  await expect(text).toHaveValue(/\[Result "1-0"\]/);
  await expect(text).toHaveValue(/Qxf7#/);
  await expect(text).toHaveValue(/\[%clk 0:0\d:\d\d\]/);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar PGN' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`menscacs-${id}.pgn`);

  // Quien mira sin haber jugado también puede revisarla.
  const guest = await newSeat(browser, info, 'invitado', false);
  await guest.page.goto(`/game/${id}/analysis`);
  await expect(guest.page.getByTestId('analysis-result')).toHaveText('Ganan las blancas por jaque mate');

  for (const seat of [white, black, guest]) await seat.context.close();
});

test('en la revisión se prueban variantes sin tocar la partida', async ({ browser }, info) => {
  const white = await newSeat(browser, info, 'blancas');
  const black = await newSeat(browser, info, 'negras');
  const id = await newGame(white, black);
  await white.page.goto(`/game/${id}`);
  await black.page.goto(`/game/${id}`);
  await play(white, black, 'e2', 'e4');
  await play(black, white, 'e7', 'e5');
  await play(white, black, 'g1', 'f3');
  await play(black, white, 'b8', 'c6');
  await white.page.getByRole('button', { name: 'Abandonar' }).click();
  await white.page.getByRole('dialog').getByRole('button', { name: 'Sí, abandonar' }).click();
  await white.page.goto(`/game/${id}/analysis`);
  const page = white.page;

  const gameMoves = page.locator('[data-ply]');
  const variationMoves = page.locator('[data-variation="true"]');
  const piece = (name: string) => square(page, name);
  /** Mueve en el tablero de análisis; el foco queda en el tablero y las flechas siguen recorriendo las jugadas. */
  async function tryMove(from: string, to: string): Promise<void> {
    await piece(from).click();
    await piece(to).click();
  }

  await expect(gameMoves).toHaveCount(4);

  // Una jugada distinta de la partida crea una rama y deja la original.
  await page.locator('[data-ply="2"]').click();
  await tryMove('d2', 'd4');
  await expect(piece('d4')).toHaveAttribute('data-piece', 'wP');
  await expect(variationMoves).toHaveCount(1);
  await expect(gameMoves).toHaveCount(4);
  // En una variante no se muestran los relojes.
  await expect(page.getByTestId('clock-white')).toHaveCount(0);

  // Rama dentro de la rama: se juega d5, se vuelve y se juega exd4.
  await tryMove('d7', 'd5');
  await expect(variationMoves).toHaveCount(2);
  await page.keyboard.press('ArrowLeft');
  await tryMove('e5', 'd4');
  await expect(variationMoves).toHaveCount(3);
  await expect(piece('d4')).toHaveAttribute('data-piece', 'bP');

  // Retroceder más allá del cruce y avanzar va por la partida; la tecla 1 entra en la variante.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(piece('d4')).not.toHaveAttribute('data-piece', /.+/);
  await page.keyboard.press('ArrowRight');
  await expect(piece('d4')).not.toHaveAttribute('data-piece', /.+/);
  await expect(piece('f3')).toHaveAttribute('data-piece', 'wN');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('1');
  await expect(piece('d4')).toHaveAttribute('data-piece', 'wP');
  // Dentro de la variante, → sigue su continuación principal (d5) y 1 entra en la subvariante exd4.
  await page.keyboard.press('ArrowRight');
  await expect(piece('d5')).toHaveAttribute('data-piece', 'bP');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('1');
  await expect(piece('d4')).toHaveAttribute('data-piece', 'bP');
  // Sin variante con ese número, la tecla no hace nada.
  await page.keyboard.press('2');
  await expect(piece('d4')).toHaveAttribute('data-piece', 'bP');

  // Repetir una jugada que ya existe entra en su rama y no la duplica.
  await page.locator('[data-ply="2"]').click();
  await tryMove('d2', 'd4');
  await expect(variationMoves).toHaveCount(3);
  await expect(piece('d4')).toHaveAttribute('data-piece', 'wP');

  // Borrar la variante vuelve a la partida.
  await page.getByRole('button', { name: 'Borrar variante' }).click();
  await expect(variationMoves).toHaveCount(0);
  await expect(gameMoves).toHaveCount(4);
  await expect(piece('d2')).toHaveAttribute('data-piece', 'wP');
  await expect(piece('e5')).toHaveAttribute('data-piece', 'bP');
  await expect(page.getByRole('button', { name: 'Borrar variante' })).toHaveCount(0);
  for (const seat of [white, black]) await seat.context.close();
});

test('con las negras el tablero de la revisión arranca desde su lado', async ({ browser }, info) => {
  const white = await newSeat(browser, info, 'blancas');
  const black = await newSeat(browser, info, 'negras');
  const id = await newGame(white, black);
  await white.page.goto(`/game/${id}`);
  await white.page.getByRole('button', { name: 'Abandonar' }).click();
  await white.page.getByRole('dialog').getByRole('button', { name: 'Sí, abandonar' }).click();
  await black.page.goto(`/game/${id}/analysis`);
  await expect(black.page.getByTestId('analysis-result')).toHaveText('Ganan las negras por abandono');
  // Sin jugadas no hay nada que recorrer, pero la pantalla y el PGN existen.
  await expect(black.page.locator('.board-file').first()).toHaveText('h');
  await black.page.getByText('Ver PGN').click();
  await expect(black.page.getByTestId('pgn-text')).toHaveValue(/\[Result "0-1"\]/);
  for (const seat of [white, black]) await seat.context.close();
});

test('una partida en curso no se puede revisar todavía', async ({ browser }, info) => {
  const white = await newSeat(browser, info, 'blancas');
  const black = await newSeat(browser, info, 'negras');
  const id = await newGame(white, black);
  await white.page.goto(`/game/${id}/analysis`);
  await expect(white.page.getByTestId('analysis-unavailable')).toHaveText('La revisión está disponible cuando la partida termina.');
  await expect(white.page.getByRole('grid', { name: 'Tablero de ajedrez' })).toHaveCount(0);
  await white.page.getByRole('link', { name: 'Ir a la partida' }).click();
  await expect(white.page).toHaveURL(new RegExp(`/game/${id}$`));
  for (const seat of [white, black]) await seat.context.close();
});

test('una partida que no existe muestra el aviso', async ({ page }) => {
  await page.goto('/game/no-existe-nunca/analysis');
  await expect(page.getByRole('heading', { name: 'No encontramos esta partida' })).toBeVisible();
});

test('el análisis se guarda por usuario y es privado', async ({ browser }, info) => {
  const white = await newSeat(browser, info, 'blancas');
  const black = await newSeat(browser, info, 'negras');
  const id = await newGame(white, black);
  await white.page.goto(`/game/${id}`);
  await black.page.goto(`/game/${id}`);
  await play(white, black, 'e2', 'e4');
  await play(black, white, 'e7', 'e5');
  await white.page.getByRole('button', { name: 'Abandonar' }).click();
  await white.page.getByRole('dialog').getByRole('button', { name: 'Sí, abandonar' }).click();
  await white.page.goto(`/game/${id}/analysis`);
  const page = white.page;
  const variationMoves = page.locator('[data-variation="true"]');
  const status = page.getByTestId('analysis-save-status');

  // Una variante con una rama adentro: 1...c5 y, desde ahí, 2.Nf3 y 2.c3.
  await page.locator('[data-ply="1"]').click();
  await square(page, 'c7').click();
  await square(page, 'c5').click();
  await square(page, 'g1').click();
  await square(page, 'f3').click();
  await page.keyboard.press('ArrowLeft');
  await square(page, 'c2').click();
  await square(page, 'c3').click();
  await expect(variationMoves).toHaveCount(3);

  // Los cambios se agrupan y se guardan solos unos segundos después.
  await expect(status).toHaveAttribute('data-status', 'saved');

  await page.reload();
  await expect(page.locator('[data-ply]')).toHaveCount(2);
  await expect(variationMoves).toHaveCount(3);

  // El otro jugador no recibe nada del análisis ajeno.
  await black.page.goto(`/game/${id}/analysis`);
  await expect(black.page.locator('[data-ply]')).toHaveCount(2);
  await expect(black.page.locator('[data-variation="true"]')).toHaveCount(0);
  expect(await (await black.page.request.get(`/api/games/${id}/analysis`)).json()).toEqual({ ok: true, analysis: null });

  // Sin cuenta funciona en memoria y avisa que no se guarda.
  const guest = await newSeat(browser, info, 'invitado', false);
  await guest.page.goto(`/game/${id}/analysis`);
  await expect(guest.page.getByTestId('analysis-save-anonymous')).toBeVisible();
  expect((await guest.page.request.get(`/api/games/${id}/analysis`)).status()).toBe(401);
  for (const seat of [white, black, guest]) await seat.context.close();
});
