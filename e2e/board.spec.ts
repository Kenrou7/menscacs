import { test, expect, type Page } from '@playwright/test';

const square = (page: Page, name: string) => page.locator(`[data-square="${name}"]`);
const board = (page: Page) => page.getByRole('grid', { name: 'Tablero de ajedrez' });
const announcer = (page: Page) => page.locator('.board-wrap [aria-live]');

async function click(page: Page, name: string): Promise<void> {
  await square(page, name).click();
}

async function play(page: Page, from: string, to: string): Promise<void> {
  await click(page, from);
  await click(page, to);
}

async function drag(page: Page, from: string, to: string): Promise<void> {
  await square(page, from).scrollIntoViewIfNeeded();
  const a = await square(page, from).boundingBox();
  const b = await square(page, to).boundingBox();
  if (!a || !b) throw new Error('Casilla fuera de pantalla');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}

test('muestra las coordenadas a-h y 1-8 y las sigue mostrando al girar el tablero', async ({ page }) => {
  await page.goto('/game/x/analysis');
  await expect(board(page)).toBeVisible();
  await expect(page.locator('.board-file')).toHaveText(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  await expect(page.locator('.board-rank')).toHaveText(['8', '7', '6', '5', '4', '3', '2', '1']);

  await page.getByRole('button', { name: 'Girar tablero' }).click();
  await expect(board(page)).toHaveAttribute('data-orientation', 'black');
  await expect(page.locator('.board-file')).toHaveText(['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a']);
  await expect(page.locator('.board-rank')).toHaveText(['1', '2', '3', '4', '5', '6', '7', '8']);
  // Arriba a la izquierda queda h1; abajo a la izquierda, h8 con las dos etiquetas.
  await expect(square(page, 'h1').locator('.board-rank')).toHaveText('1');
  await expect(square(page, 'h8').locator('.board-file')).toHaveText('h');
  await expect(square(page, 'h8').locator('.board-rank')).toHaveText('8');
});

test('las franjas muestran Negras arriba y Blancas abajo, sin Elo, y se intercambian al girar', async ({ page }) => {
  await page.goto('/game/x/analysis');
  const strips = page.locator('.player-strip');
  await expect(strips).toHaveText(['Negras', 'Blancas']);
  await expect(page.locator('.player-strip-elo')).toHaveCount(0);
  const top = await strips.first().boundingBox();
  const grid = await board(page).boundingBox();
  expect(top!.y + top!.height).toBeLessThanOrEqual(grid!.y);

  await page.getByRole('button', { name: 'Girar tablero' }).click();
  await expect(strips).toHaveText(['Blancas', 'Negras']);
});

test('las piezas son los SVG servidos por la app y cargan', async ({ page }) => {
  await page.goto('/game/x/analysis');
  const pieces = page.locator('.board-piece img.piece');
  await expect(pieces).toHaveCount(32);
  await expect(square(page, 'e1').locator('img')).toHaveAttribute('src', '/pieces/wK.svg');
  await expect(square(page, 'g8').locator('img')).toHaveAttribute('src', '/pieces/bN.svg');
  const loaded = () =>
    pieces.evaluateAll((imgs) => imgs.filter((img) => (img as HTMLImageElement).naturalWidth > 0).length);
  await expect.poll(loaded).toBe(32);
});

test('el tablero cuadrado cabe en el ancho disponible y bloquea el desplazamiento táctil', async ({ page }, info) => {
  await page.goto('/game/x/analysis');
  const box = await board(page).boundingBox();
  expect(box).not.toBeNull();
  expect(Math.abs(box!.width - box!.height)).toBeLessThanOrEqual(1);
  const viewport = page.viewportSize()!;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
  if (info.project.name === 'mobile') expect(box!.width).toBeGreaterThan(300);
  else expect(box!.width).toBeLessThanOrEqual(560);
  expect(await board(page).evaluate((el) => getComputedStyle(el).touchAction)).toBe('none');
});

test('mover tocando origen y destino marca destinos, última jugada y la anuncia', async ({ page }) => {
  await page.goto('/game/x/analysis');
  await click(page, 'e2');
  await expect(square(page, 'e2')).toHaveAttribute('data-selected', 'true');
  await expect(square(page, 'e3')).toHaveAttribute('data-legal', 'move');
  await expect(square(page, 'e4')).toHaveAttribute('data-legal', 'move');
  await expect(square(page, 'e5')).not.toHaveAttribute('data-legal', /.+/);

  await click(page, 'e4');
  await expect(square(page, 'e4')).toHaveAttribute('data-piece', 'wP');
  await expect(square(page, 'e2')).not.toHaveAttribute('data-piece', /.+/);
  await expect(square(page, 'e2')).toHaveAttribute('data-last-move', 'true');
  await expect(square(page, 'e4')).toHaveAttribute('data-last-move', 'true');
  await expect(announcer(page)).toHaveText('Peón a e4');
  await expect(page.getByTestId('status')).toHaveText('Juegan las negras.');
});

test('tocar la pieza seleccionada la deselecciona', async ({ page }) => {
  await page.goto('/game/x/analysis');
  await click(page, 'g1');
  await expect(square(page, 'g1')).toHaveAttribute('data-selected', 'true');
  await click(page, 'g1');
  await expect(square(page, 'g1')).not.toHaveAttribute('data-selected', /.+/);
});

test('mover arrastrando no desplaza la página', async ({ page }) => {
  await page.goto('/game/x/analysis');
  // Con las franjas, en 1280×800 la fila 1 queda debajo del borde: primero se lleva el tablero a la vista.
  await board(page).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await drag(page, 'g1', 'f3');
  await expect(square(page, 'f3')).toHaveAttribute('data-piece', 'wN');
  await expect(announcer(page)).toHaveText('Caballo a f3');
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});

test('soltar fuera de una casilla legal no mueve', async ({ page }) => {
  await page.goto('/game/x/analysis');
  await drag(page, 'g1', 'g5');
  await expect(square(page, 'g1')).toHaveAttribute('data-piece', 'wN');
  await expect(square(page, 'g5')).not.toHaveAttribute('data-piece', /.+/);
});

test('se juega por teclado: Tab, flechas y Enter', async ({ page }) => {
  await page.goto('/game/x/analysis');
  await page.getByRole('button', { name: 'Girar tablero' }).focus();
  await page.keyboard.press('Tab');
  await expect(square(page, 'e2')).toBeFocused();
  await expect(square(page, 'e2')).toHaveAttribute('aria-label', 'e2, peón blanco');

  await page.keyboard.press('Enter');
  await expect(square(page, 'e2')).toHaveAttribute('data-selected', 'true');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(square(page, 'e4')).toBeFocused();
  await expect(square(page, 'e4')).toHaveAttribute('aria-label', 'e4, vacía, jugada posible');
  await page.keyboard.press('Enter');
  await expect(square(page, 'e4')).toHaveAttribute('data-piece', 'wP');
  await expect(announcer(page)).toHaveText('Peón a e4');

  // Un solo tab stop: Tab sale del tablero.
  await page.keyboard.press('Tab');
  await expect(board(page).locator(':focus')).toHaveCount(0);
});

test('Escape cancela la selección', async ({ page }) => {
  await page.goto('/game/x/analysis');
  await square(page, 'e2').focus();
  await page.keyboard.press('Enter');
  await expect(square(page, 'e2')).toHaveAttribute('data-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(square(page, 'e2')).not.toHaveAttribute('data-selected', /.+/);
});

test('marca el rey en jaque y el anuncio lo dice', async ({ page }) => {
  await page.goto('/game/x/analysis');
  await play(page, 'e2', 'e4');
  await play(page, 'f7', 'f6');
  await play(page, 'd1', 'h5');
  await expect(square(page, 'e8')).toHaveAttribute('data-check', 'true');
  await expect(announcer(page)).toHaveText('Dama a h5, jaque');
});

test('captura marcada con anillo y jugada al paso', async ({ page }) => {
  await page.goto(`/game/x/analysis?fen=${encodeURIComponent('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1')}`);
  await click(page, 'e4');
  await expect(square(page, 'd5')).toHaveAttribute('data-legal', 'capture');
  await expect(square(page, 'e5')).toHaveAttribute('data-legal', 'move');
  await click(page, 'd5');
  await expect(announcer(page)).toHaveText('Peón captura en d5');
});

test('al coronar se elige la pieza, y Escape cancela', async ({ page }) => {
  await page.goto(`/game/x/analysis?fen=${encodeURIComponent('4k3/1P6/8/8/8/8/8/4K3 w - - 0 1')}`);
  await play(page, 'b7', 'b8');
  const picker = page.getByRole('group', { name: 'Elegí la pieza para coronar' });
  await expect(picker).toBeVisible();
  await expect(picker.getByRole('button')).toHaveCount(5);
  await expect(square(page, 'b7')).toHaveAttribute('data-piece', 'wP');

  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(square(page, 'b7')).toHaveAttribute('data-piece', 'wP');
  await expect(square(page, 'b7')).toHaveAttribute('data-selected', 'true');

  await click(page, 'b8');
  await picker.getByRole('button', { name: 'Caballo' }).click();
  await expect(square(page, 'b8')).toHaveAttribute('data-piece', 'wN');
  await expect(announcer(page)).toHaveText('Peón a b8 corona caballo');
});

test('un FEN inválido cae a la posición inicial', async ({ page }) => {
  await page.goto('/game/x/analysis?fen=esto-no-es-un-fen');
  await expect(square(page, 'e2')).toHaveAttribute('data-piece', 'wP');
});

test('el tablero deja de ser interactivo al terminar la partida', async ({ page }) => {
  await page.goto('/game/x/analysis');
  await play(page, 'f2', 'f3');
  await play(page, 'e7', 'e5');
  await play(page, 'g2', 'g4');
  await play(page, 'd8', 'h4');
  await expect(page.getByTestId('status')).toHaveText('La partida terminó.');
  await click(page, 'a2');
  await expect(square(page, 'a2')).not.toHaveAttribute('data-selected', /.+/);
});
