import { test, expect, type Browser, type BrowserContext, type Page, type TestInfo } from '@playwright/test';

const unique = (prefix: string): string => `${prefix}${Math.random().toString(36).slice(2, 8)}`;

const square = (page: Page, name: string) => page.locator(`[data-square="${name}"]`);
const status = (page: Page) => page.getByTestId('game-status');

interface Seat {
  page: Page;
  context: BrowserContext;
  name: string;
}

interface Table {
  id: string;
  white: Seat;
  black: Seat;
}

/** Un navegador aparte (con su propia sesión) que respeta el tamaño del proyecto: computadora o celular. */
async function newSeat(browser: Browser, info: TestInfo, prefix: string): Promise<Seat> {
  const { baseURL, viewport, isMobile, hasTouch } = info.project.use;
  const context = await browser.newContext({ baseURL, viewport, isMobile, hasTouch });
  const page = await context.newPage();
  const name = unique(prefix);
  const login = await page.request.post('/api/auth/test-login', { data: { name } });
  expect(login.ok()).toBe(true);
  return { page, context, name };
}

/** Dos jugadores con partida 5+0 ya empezada (blancas crea, negras se une) y los dos en `/game/:id`. */
async function openTable(browser: Browser, info: TestInfo): Promise<Table> {
  const white = await newSeat(browser, info, 'blancas');
  const black = await newSeat(browser, info, 'negras');
  const created = await white.page.request.post('/api/games', {
    data: { timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 }, color: 'white', handicap: null },
  });
  expect(created.ok()).toBe(true);
  const { id } = (await created.json()) as { id: string };
  const joined = await black.page.request.post(`/api/games/${id}/join`);
  expect(joined.ok()).toBe(true);
  await white.page.goto(`/game/${id}`);
  await black.page.goto(`/game/${id}`);
  return { id, white, black };
}

async function closeTable(table: Table): Promise<void> {
  await table.white.context.close();
  await table.black.context.close();
}

/** Juega tocando origen y destino y espera a que los dos vean la jugada. */
async function move(table: Table, by: Seat, from: string, to: string): Promise<void> {
  await square(by.page, from).click();
  await square(by.page, to).click();
  for (const seat of [table.white, table.black]) await expect(square(seat.page, to)).toHaveAttribute('data-piece', /.+/);
}

test('dos navegadores juegan una partida entera hasta el mate', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  try {
    const { white, black } = table;
    for (const seat of [white, black]) {
      for (const [color, who] of [
        ['white', white],
        ['black', black],
      ] as const) {
        const strip = seat.page.locator(`.player-strip[data-color="${color}"]`);
        await expect(strip).toContainText(who.name);
        await expect(strip).toContainText('(1200)');
        await expect(strip.locator('svg.player-strip-image')).toBeVisible();
      }
    }
    // Cada uno ve su color abajo.
    await expect(white.page.getByRole('grid')).toHaveAttribute('data-orientation', 'white');
    await expect(black.page.getByRole('grid')).toHaveAttribute('data-orientation', 'black');
    await expect(status(white.page)).toHaveText('Te toca.');
    await expect(status(black.page)).toHaveText('Juegan las blancas.');

    // Mate del loco.
    await move(table, white, 'f2', 'f3');
    await expect(status(black.page)).toHaveText('Te toca.');
    await move(table, black, 'e7', 'e5');
    await move(table, white, 'g2', 'g4');
    await move(table, black, 'd8', 'h4');

    for (const seat of [white, black]) {
      await expect(status(seat.page)).toHaveText('Ganan las negras por jaque mate');
      await expect(seat.page.getByRole('button', { name: 'Abandonar' })).toHaveCount(0);
      await expect(seat.page.locator('.move-button')).toHaveText(['f3', 'e5', 'g4', '♕h4#']);
    }
  } finally {
    await closeTable(table);
  }
});

test('repasar jugadas anteriores no afecta la partida', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  try {
    const { white, black } = table;
    await move(table, white, 'f2', 'f3');
    await move(table, black, 'e7', 'e5');
    await move(table, white, 'g2', 'g4');

    await white.page.getByRole('button', { name: 'Ir al inicio' }).click();
    await expect(square(white.page, 'f2')).toHaveAttribute('data-piece', 'wP');
    await expect(square(white.page, 'f3')).not.toHaveAttribute('data-piece', /.+/);
    await expect(white.page.getByTestId('review-notice')).toContainText('Estás viendo una jugada anterior');
    // El otro navegador sigue en vivo y la partida no se tocó.
    await expect(square(black.page, 'g4')).toHaveAttribute('data-piece', 'wP');
    await expect(black.page.getByTestId('review-notice')).toHaveCount(0);

    // Mientras uno repasa, el rival juega: lo que ve el que repasa no cambia hasta que vuelve.
    await square(black.page, 'd8').click();
    await square(black.page, 'h4').click();
    await expect(status(black.page)).toHaveText('Ganan las negras por jaque mate');
    await expect(square(white.page, 'h4')).not.toHaveAttribute('data-piece', /.+/);
    await expect(white.page.getByRole('button', { name: 'Volver a la partida' })).toBeVisible();

    // Con el teclado también se repasa (el foco no está en el tablero).
    await white.page.getByRole('button', { name: 'Volver a la partida' }).click();
    await expect(white.page.getByTestId('review-notice')).toHaveCount(0);
    await expect(square(white.page, 'h4')).toHaveAttribute('data-piece', 'bQ');
    await white.page.keyboard.press('Home');
    await expect(square(white.page, 'f2')).toHaveAttribute('data-piece', 'wP');
    await white.page.keyboard.press('ArrowRight');
    await expect(square(white.page, 'f3')).toHaveAttribute('data-piece', 'wP');
    await white.page.locator('.move-button[data-ply="4"]').click();
    await expect(white.page.getByTestId('review-notice')).toHaveCount(0);
    await expect(status(white.page)).toHaveText('Ganan las negras por jaque mate');
  } finally {
    await closeTable(table);
  }
});

test('abandonar pide confirmación', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  try {
    const { white, black } = table;
    await white.page.getByRole('button', { name: 'Abandonar' }).click();
    const dialog = white.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('¿Abandonar la partida?');

    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();
    await expect(status(white.page)).toHaveText('Te toca.');
    await expect(status(black.page)).toHaveText('Juegan las blancas.');

    await white.page.getByRole('button', { name: 'Abandonar' }).click();
    await white.page.getByRole('dialog').getByRole('button', { name: 'Sí, abandonar' }).click();
    for (const seat of [white, black]) await expect(status(seat.page)).toHaveText('Ganan las negras por abandono');
  } finally {
    await closeTable(table);
  }
});

test('revancha: tras abandonar, el rival recibe el desafío y juega con los colores invertidos', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  try {
    const { white, black } = table;
    await expect(white.page.getByTestId('rematch-button')).toHaveCount(0);
    await white.page.getByRole('button', { name: 'Abandonar' }).click();
    await white.page.getByRole('dialog').getByRole('button', { name: 'Sí, abandonar' }).click();
    for (const seat of [white, black]) await expect(status(seat.page)).toHaveText('Ganan las negras por abandono');

    await white.page.getByTestId('rematch-button').click();
    await expect(white.page).toHaveURL(/\/challenge\/[\w-]+$/);
    const rematchId = new URL(white.page.url()).pathname.split('/').at(-1) ?? '';

    const notice = black.page.getByTestId('challenge-notice');
    await expect(notice).toContainText(`@${white.name} te desafía`);
    await notice.getByRole('link', { name: 'Ver y aceptar' }).click();
    await black.page.getByRole('button', { name: 'Aceptar y jugar' }).click();
    for (const seat of [white, black]) await expect(seat.page).toHaveURL(new RegExp(`/game/${rematchId}$`));

    // Colores invertidos: ahora las negras las lleva quien antes jugaba con blancas.
    await expect(white.page.getByRole('grid')).toHaveAttribute('data-orientation', 'black');
    await expect(black.page.getByRole('grid')).toHaveAttribute('data-orientation', 'white');
    await expect(status(black.page)).toHaveText('Te toca.');
  } finally {
    await closeTable(table);
  }
});

test('el botón de sonido silencia y reactiva', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  try {
    const toggle = table.white.page.getByTestId('sound-toggle');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle).toHaveText('Activar sonido');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  } finally {
    await closeTable(table);
  }
});

test('tablas por acuerdo: se ofrecen con la jugada y el rival acepta', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  try {
    const { white, black } = table;
    // Con el turno del rival no se puede ofrecer.
    await expect(black.page.getByLabel('Ofrecer tablas con esta jugada')).toBeDisabled();
    await white.page.getByLabel('Ofrecer tablas con esta jugada').check();
    await move(table, white, 'e2', 'e4');

    await expect(white.page.getByText('Ofreciste tablas')).toBeVisible();
    const offer = black.page.getByTestId('draw-offer');
    await expect(offer).toContainText('Tu rival ofrece tablas');
    await offer.getByRole('button', { name: 'Aceptar' }).click();
    for (const seat of [white, black]) await expect(status(seat.page)).toHaveText('Tablas por acuerdo');
  } finally {
    await closeTable(table);
  }
});

test('el rival puede rechazar las tablas y la partida sigue', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  try {
    const { white, black } = table;
    await white.page.getByLabel('Ofrecer tablas con esta jugada').check();
    await move(table, white, 'e2', 'e4');
    await black.page.getByTestId('draw-offer').getByRole('button', { name: 'Rechazar' }).click();
    await expect(black.page.getByTestId('draw-offer')).toHaveCount(0);
    await expect(white.page.getByText('Ofreciste tablas')).toHaveCount(0);
    await expect(status(black.page)).toHaveText('Te toca.');
  } finally {
    await closeTable(table);
  }
});

test('el reloj coincide con el del servidor y corre solo para quien tiene el turno', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  try {
    const { white, black } = table;
    for (const seat of [white, black]) {
      await expect(seat.page.getByTestId('clock-white')).toHaveText('5:00');
      await expect(seat.page.getByTestId('clock-black')).toHaveText('5:00');
      await expect(seat.page.getByTestId('clock-white')).toHaveAttribute('data-running', 'false');
      await expect(seat.page.getByTestId('first-move-notice')).toContainText('primera jugada');
    }

    await move(table, white, 'e2', 'e4');
    for (const seat of [white, black]) {
      await expect(seat.page.getByTestId('clock-black')).toHaveAttribute('data-running', 'true');
      await expect(seat.page.getByTestId('clock-white')).toHaveAttribute('data-running', 'false');
      await expect(seat.page.getByTestId('first-move-notice')).toHaveCount(0);
    }
    await white.page.waitForTimeout(2_200);

    const seconds = (text: string): number => {
      const [m, s] = text.split(':').map(Number);
      return (m ?? 0) * 60 + (s ?? 0);
    };
    const fromServer = async (): Promise<number> => {
      const res = await white.page.request.get(`/api/games/${table.id}`);
      const body = (await res.json()) as { game: { clock: { blackMs: number } } };
      return body.game.clock.blackMs / 1000;
    };
    for (const seat of [white, black]) {
      const shown = seconds((await seat.page.getByTestId('clock-black').textContent()) ?? '');
      const real = await fromServer();
      expect(Math.abs(shown - real)).toBeLessThanOrEqual(1.5);
      expect(shown).toBeLessThan(300);
    }
    // El de blancas quedó quieto.
    await expect(white.page.getByTestId('clock-white')).toHaveText('5:00');
  } finally {
    await closeTable(table);
  }
});

test('se avisa la pérdida de conexión, se reconecta sola y el estado se actualiza', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  try {
    const { white, black } = table;
    // Se vuelve a abrir la pantalla del que va a perder la conexión, ya interceptando el WebSocket.
    const sockets: { close: () => void }[] = [];
    let blocked = false;
    await black.page.routeWebSocket(/\/api\/games\/[^/]+\/ws$/, (ws) => {
      if (blocked) {
        ws.close();
        return;
      }
      ws.connectToServer();
      sockets.push(ws);
    });
    await black.page.goto(`/game/${table.id}`);
    await expect(status(black.page)).toHaveText('Juegan las blancas.');

    blocked = true;
    sockets.forEach((ws) => ws.close());
    await expect(black.page.getByTestId('connection-status')).toContainText('Se perdió la conexión. Reconectando');

    // Mientras tanto la partida sigue.
    await square(white.page, 'e2').click();
    await square(white.page, 'e4').click();
    await expect(square(white.page, 'e4')).toHaveAttribute('data-piece', 'wP');
    await expect(square(black.page, 'e4')).not.toHaveAttribute('data-piece', /.+/);

    blocked = false;
    await expect(black.page.getByTestId('connection-status')).toContainText('Conexión restablecida', { timeout: 15_000 });
    await expect(square(black.page, 'e4')).toHaveAttribute('data-piece', 'wP');
    await expect(status(black.page)).toHaveText('Te toca.');
    await expect(black.page.getByTestId('connection-status')).toHaveText('', { timeout: 8_000 });
  } finally {
    await closeTable(table);
  }
});

test('quien mira sin cuenta ve la partida pero no puede mover', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  const { baseURL, viewport, isMobile, hasTouch } = info.project.use;
  const context = await browser.newContext({ baseURL, viewport, isMobile, hasTouch });
  try {
    const page = await context.newPage();
    await page.goto(`/game/${table.id}`);
    await expect(status(page)).toHaveText('Juegan las blancas.');
    await expect(page.locator('.player-strip[data-color="white"]')).toContainText(table.white.name);
    await expect(page.getByRole('grid')).toHaveAttribute('data-orientation', 'white');
    await square(page, 'e2').click();
    await expect(square(page, 'e2')).not.toHaveAttribute('data-selected', /.+/);
    await expect(page.getByRole('button', { name: 'Abandonar' })).toHaveCount(0);

    // Y ve las jugadas en vivo.
    await move(table, table.white, 'e2', 'e4');
    await expect(square(page, 'e4')).toHaveAttribute('data-piece', 'wP');
  } finally {
    await context.close();
    await closeTable(table);
  }
});

test('jugada anticipada: negras la ponen y sale sola apenas mueven las blancas', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  try {
    const { black } = table;
    await square(black.page, 'e7').click();
    await square(black.page, 'e5').click();
    await expect(square(black.page, 'e5')).toHaveAttribute('data-premove', 'true');
    await expect(black.page.getByTestId('premove-notice')).toBeVisible();

    await move(table, table.white, 'e2', 'e4');
    await expect(square(black.page, 'e5')).toHaveAttribute('data-piece', 'bP');
    await expect(square(table.white.page, 'e5')).toHaveAttribute('data-piece', 'bP');
    await expect(black.page.getByTestId('premove-notice')).toHaveCount(0);
  } finally {
    await closeTable(table);
  }
});

test('jugada anticipada: se cancela con botón derecho o tocando otra casilla', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  try {
    const { black } = table;
    await square(black.page, 'd7').click();
    await square(black.page, 'd5').click();
    await expect(black.page.getByTestId('premove-notice')).toBeVisible();
    await square(black.page, 'a1').click({ button: 'right' });
    await expect(black.page.getByTestId('premove-notice')).toHaveCount(0);
    await expect(square(black.page, 'd5')).not.toHaveAttribute('data-premove', 'true');

    await square(black.page, 'd7').click();
    await square(black.page, 'd6').click();
    await expect(black.page.getByTestId('premove-notice')).toBeVisible();
    await square(black.page, 'h7').click();
    await expect(black.page.getByTestId('premove-notice')).toHaveCount(0);

    await move(table, table.white, 'e2', 'e4');
    await expect(square(black.page, 'd5')).not.toHaveAttribute('data-piece', /.+/);
    await expect(square(black.page, 'd6')).not.toHaveAttribute('data-piece', /.+/);
  } finally {
    await closeTable(table);
  }
});

test('jugada anticipada: si ya no es legal se descarta sin avisar', async ({ browser }, info) => {
  const table = await openTable(browser, info);
  try {
    const { black } = table;
    // La dama no puede salir por la diagonal mientras el peón de e7 siga ahí.
    await square(black.page, 'd8').click();
    await square(black.page, 'h4').click();
    await expect(black.page.getByTestId('premove-notice')).toBeVisible();

    await move(table, table.white, 'f2', 'f3');
    await expect(black.page.getByTestId('premove-notice')).toHaveCount(0);
    await expect(square(black.page, 'h4')).not.toHaveAttribute('data-piece', /.+/);
    await expect(square(black.page, 'd8')).toHaveAttribute('data-piece', 'bQ');
  } finally {
    await closeTable(table);
  }
});

test('una partida inexistente muestra que no se encontró', async ({ page }) => {
  await page.goto('/game/noexiste12345');
  await expect(page.getByRole('heading', { name: 'No encontramos esta partida' })).toBeVisible();
});
