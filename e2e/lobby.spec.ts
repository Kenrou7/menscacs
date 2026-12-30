import { test, expect } from '@playwright/test';
import { newSeat, type Seat } from './seats';

/** Crea una partida desde `/play` con el modo de invitación pedido y espera la pantalla del desafío. */
async function createFromForm(host: Seat, mode: 'Publicar en partidas abiertas' | 'Desafiar a un usuario', opponent?: string) {
  const { page } = host;
  await page.goto('/play');
  await page.getByRole('radio', { name: mode }).check();
  if (opponent) await page.getByLabel('Nombre de usuario del rival').fill(opponent);
  await page.getByRole('button', { name: 'Crear partida' }).click();
  await expect(page).toHaveURL(/\/challenge\/[\w-]+$/);
  return new URL(page.url()).pathname.split('/').pop() ?? '';
}

const rowOf = (seat: Seat, creator: Seat) => seat.page.getByTestId('open-game').filter({ hasText: creator.name });

test('una partida abierta aparece y desaparece sin recargar, y no se acepta la propia', async ({ browser }, info) => {
  const host = await newSeat(browser, info, 'abre');
  const guest = await newSeat(browser, info, 'entra');
  const watcher = await newSeat(browser, info, 'mira', false);
  for (const seat of [guest, watcher]) await seat.page.goto('/play');
  await expect(guest.page.getByText('Por ahora no hay partidas abiertas').or(guest.page.getByTestId('open-game').first())).toBeVisible();

  const id = await createFromForm(host, 'Publicar en partidas abiertas');

  // Sin recargar: la lista se completa sola, también para quien no tiene cuenta.
  await expect(rowOf(guest, host)).toBeVisible();
  await expect(rowOf(watcher, host)).toBeVisible();
  await expect(rowOf(guest, host)).toContainText('5+0');
  await expect(rowOf(guest, host)).toContainText('Blitz');

  // El creador ve la suya marcada y sin forma de aceptarla.
  const mine = await host.context.newPage();
  await mine.goto('/play');
  const own = mine.getByTestId('open-game').filter({ hasText: host.name });
  await expect(own.getByText('Tuya')).toBeVisible();
  await expect(own.getByRole('link')).toHaveCount(0);

  await rowOf(guest, host).getByRole('link', { name: `Jugar contra ${host.name}` }).click();
  await expect(guest.page).toHaveURL(new RegExp(`/challenge/${id}$`));
  await guest.page.getByRole('button', { name: 'Aceptar y jugar' }).click();
  await expect(guest.page).toHaveURL(new RegExp(`/game/${id}$`));
  await expect(host.page).toHaveURL(new RegExp(`/game/${id}$`));

  await expect(rowOf(watcher, host)).toHaveCount(0);
  await expect(own).toHaveCount(0);
  for (const seat of [host, guest, watcher]) await seat.context.close();
});

test('si el creador se va, su partida abierta se retira sola', async ({ browser }, info) => {
  test.setTimeout(60_000);
  const host = await newSeat(browser, info, 'seva');
  const watcher = await newSeat(browser, info, 'mira', false);
  await watcher.page.goto('/play');
  await createFromForm(host, 'Publicar en partidas abiertas');
  await expect(rowOf(watcher, host)).toBeVisible();

  await host.context.close();
  // El servidor espera unos segundos por si vuelve antes de retirarla.
  await expect(rowOf(watcher, host)).toHaveCount(0, { timeout: 30_000 });
  await watcher.context.close();
});

test('el desafiado ve el aviso en cualquier página y lo rechaza', async ({ browser }, info) => {
  const host = await newSeat(browser, info, 'desafia');
  const guest = await newSeat(browser, info, 'recibe');
  await guest.page.goto('/settings');

  await createFromForm(host, 'Desafiar a un usuario', guest.name);
  await expect(host.page.getByText(`Esperando que @${guest.name} responda`)).toBeVisible();

  const notice = guest.page.getByTestId('challenge-notice');
  await expect(notice).toContainText(`@${host.name} te desafía`);
  await notice.getByRole('button', { name: 'Rechazar' }).click();
  await expect(notice).toHaveCount(0);
  await expect(host.page.getByRole('heading', { name: 'Desafío rechazado' })).toBeVisible();
  for (const seat of [host, guest]) await seat.context.close();
});

test('solo el desafiado puede aceptar: otra persona no ve el botón', async ({ browser }, info) => {
  const host = await newSeat(browser, info, 'desafia');
  const guest = await newSeat(browser, info, 'recibe');
  const other = await newSeat(browser, info, 'ajeno');
  await guest.page.goto('/');

  const id = await createFromForm(host, 'Desafiar a un usuario', guest.name);

  await other.page.goto(`/challenge/${id}`);
  await expect(other.page.getByText(`Este desafío es para @${guest.name}`)).toBeVisible();
  await expect(other.page.getByRole('button', { name: 'Aceptar y jugar' })).toHaveCount(0);

  await guest.page.getByTestId('challenge-notice').getByRole('link', { name: 'Ver y aceptar' }).click();
  await expect(guest.page).toHaveURL(new RegExp(`/challenge/${id}$`));
  await guest.page.getByRole('button', { name: 'Aceptar y jugar' }).click();
  await expect(guest.page).toHaveURL(new RegExp(`/game/${id}$`));
  await expect(host.page).toHaveURL(new RegExp(`/game/${id}$`));
  for (const seat of [host, guest, other]) await seat.context.close();
});

test('una abierta lleva a la espera con el tablero; cancelarla vuelve a /play y la retira', async ({ browser }, info) => {
  const host = await newSeat(browser, info, 'abre');
  const watcher = await newSeat(browser, info, 'mira', false);
  await watcher.page.goto('/play');
  await createFromForm(host, 'Publicar en partidas abiertas');

  await expect(host.page.getByRole('heading', { name: 'Buscando rival…' })).toBeVisible();
  await expect(host.page.getByRole('grid', { name: 'Tablero de ajedrez' })).toBeVisible();
  await expect(host.page.getByText('Esperando que alguien acepte…')).toBeVisible();
  // No es la pantalla del link para compartir.
  await expect(host.page.getByLabel('Link de la invitación')).toHaveCount(0);
  await expect(rowOf(watcher, host)).toBeVisible();

  await host.page.getByRole('button', { name: 'Cancelar desafío' }).click();
  await expect(host.page).toHaveURL(/\/play$/);
  await expect(rowOf(watcher, host)).toHaveCount(0);
  for (const seat of [host, watcher]) await seat.context.close();
});

test('un desafío por nombre también espera con el tablero y se puede cancelar', async ({ browser }, info) => {
  const host = await newSeat(browser, info, 'desafia');
  const guest = await newSeat(browser, info, 'recibe');
  await guest.page.goto('/');
  const id = await createFromForm(host, 'Desafiar a un usuario', guest.name);
  await expect(host.page.getByRole('heading', { name: `Esperando a @${guest.name}…` })).toBeVisible();
  await expect(host.page.getByRole('grid', { name: 'Tablero de ajedrez' })).toBeVisible();

  await host.page.getByRole('button', { name: 'Cancelar desafío' }).click();
  await expect(host.page).toHaveURL(/\/play$/);
  // Al desafiado se le va el aviso y el link ya no sirve.
  await expect(guest.page.getByTestId('challenge-notice')).toHaveCount(0);
  await guest.page.goto(`/challenge/${id}`);
  await expect(guest.page.getByRole('heading', { name: 'Este desafío se canceló' })).toBeVisible();
  for (const seat of [host, guest]) await seat.context.close();
});

test('solo una partida con reloj esperando por persona', async ({ browser }, info) => {
  const host = await newSeat(browser, info, 'abre');
  const id = await createFromForm(host, 'Publicar en partidas abiertas');

  // En otra pestaña (la primera sigue esperando y pediría confirmar al irse) se vuelve a /play:
  // el aviso ya está arriba del formulario, y crear otra da el error con el link al desafío.
  const other = await host.context.newPage();
  await other.goto('/play');
  await expect(other.getByTestId('already-waiting')).toBeVisible();
  await other.getByRole('radio', { name: 'Publicar en partidas abiertas' }).check();
  await other.getByRole('button', { name: 'Crear partida' }).click();
  await expect(other.getByText('Ya tenés un desafío esperando rival. Cancelalo antes de crear otro.')).toBeVisible();
  await other.getByRole('link', { name: 'Ver desafío' }).click();
  await expect(other).toHaveURL(new RegExp(`/challenge/${id}$`));

  // Cancelado el desafío, se puede crear otro.
  await other.getByRole('button', { name: 'Cancelar desafío' }).click();
  await expect(other).toHaveURL(/\/play$/);
  await expect(other.getByTestId('already-waiting')).toHaveCount(0);
  await expect(host.page.getByRole('heading', { name: 'Este desafío se canceló' })).toBeVisible();
  await createFromForm(host, 'Publicar en partidas abiertas');
  await host.context.close();
});

test('irse de la espera con un link pide confirmar: quedarse la mantiene y salir la cancela', async ({ browser }, info) => {
  const host = await newSeat(browser, info, 'abre');
  const watcher = await newSeat(browser, info, 'mira', false);
  await watcher.page.goto('/play');
  const id = await createFromForm(host, 'Publicar en partidas abiertas');
  await expect(rowOf(watcher, host)).toBeVisible();
  const { page } = host;
  const dialog = page.getByRole('dialog', { name: '¿Cancelar el desafío?' });

  await page.getByRole('link', { name: 'Privacidad' }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Quedarme' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/challenge/${id}$`));
  await expect(rowOf(watcher, host)).toBeVisible();

  // Atrás también se frena y la URL no cambia.
  await page.goBack();
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/challenge/${id}$`));
  await dialog.getByRole('button', { name: 'Quedarme' }).click();

  await page.getByRole('link', { name: 'Privacidad' }).click();
  await dialog.getByRole('button', { name: 'Cancelar y salir' }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(rowOf(watcher, host)).toHaveCount(0);
  await page.goto(`/challenge/${id}`);
  await expect(page.getByRole('heading', { name: 'Este desafío se canceló' })).toBeVisible();
  for (const seat of [host, watcher]) await seat.context.close();
});

test('desafiar a un usuario inexistente o a uno mismo muestra el error', async ({ browser }, info) => {
  const host = await newSeat(browser, info, 'desafia');
  const { page } = host;
  await page.goto('/play');
  await page.getByRole('radio', { name: 'Desafiar a un usuario' }).check();
  await page.getByLabel('Nombre de usuario del rival').fill('nadie_existe_aca');
  await page.getByRole('button', { name: 'Crear partida' }).click();
  await expect(page.getByText('No hay ningún usuario con ese nombre.')).toBeVisible();

  await page.getByLabel('Nombre de usuario del rival').fill(host.name);
  await page.getByRole('button', { name: 'Crear partida' }).click();
  await expect(page.getByText('No podés desafiarte a vos mismo.')).toBeVisible();
  await host.context.close();
});
