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
