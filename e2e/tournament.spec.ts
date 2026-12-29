import { expect, test } from '@playwright/test';
import { newSeat } from './seats';

test('el organizador crea un torneo suizo, la gente se inscribe por el link y el organizador empieza', async ({ browser }, info) => {
  const organizer = await newSeat(browser, info, 'org');
  const ana = await newSeat(browser, info, 'ana');
  const beto = await newSeat(browser, info, 'beto');
  const guest = await newSeat(browser, info, 'invitado', false);
  const tournamentName = `Copa ${organizer.name}`;

  // Crear: suizo con la pista de la sugerencia de rondas.
  const page = organizer.page;
  await page.goto('/tournaments/new');
  await page.getByLabel('Nombre del torneo (3 a 60 caracteres)').fill(tournamentName);
  await expect(page.getByText('Sugerencia: 3 rondas para 8 jugadores; la podés ajustar antes de empezar.')).toBeVisible();
  await page.getByLabel('Cantidad de rondas (1 a 20)').fill('2');
  await page.getByLabel('Descanso entre rondas').selectOption({ label: '2 min' });
  await page.getByRole('button', { name: 'Crear torneo' }).click();
  await expect(page).toHaveURL(/\/tournaments\/[A-Za-z0-9_-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(tournamentName);
  await expect(page.getByTestId('tournament-status')).toHaveText('Inscripción abierta');
  await expect(page.getByTestId('tournament-rounds')).toHaveText('2 rondas');
  await expect(page.getByTestId('organizer-panel')).toBeVisible();
  const url = page.url();

  // Sin cuenta: se ve el torneo pero no hay controles, solo el aviso para ingresar.
  await guest.page.goto(url);
  await expect(guest.page.getByRole('heading', { level: 1 })).toHaveText(tournamentName);
  await expect(guest.page.getByText('Para inscribirte tenés que ingresar.')).toBeVisible();
  await expect(guest.page.getByTestId('organizer-panel')).toHaveCount(0);
  await expect(guest.page.getByRole('button', { name: 'Inscribirme' })).toHaveCount(0);

  // Dos jugadores entran por el link y se inscriben.
  for (const seat of [ana, beto]) {
    await seat.page.goto(url);
    await seat.page.getByRole('button', { name: 'Inscribirme' }).click();
    await expect(seat.page.getByText('Estás inscripto en este torneo.')).toBeVisible();
    await expect(seat.page.getByRole('button', { name: 'Darme de baja' })).toBeVisible();
    // Un jugador común no ve los controles del organizador.
    await expect(seat.page.getByTestId('organizer-panel')).toHaveCount(0);
    await expect(seat.page.getByRole('button', { name: 'Empezar torneo' })).toHaveCount(0);
  }

  // El organizador recarga y ve la lista en orden de inscripción (mismo Elo).
  await page.reload();
  const players = page.getByTestId('tournament-player');
  await expect(players).toHaveCount(2);
  await expect(players.nth(0)).toContainText(ana.name);
  await expect(players.nth(0)).toContainText('Elo 1200');
  await expect(players.nth(1)).toContainText(beto.name);

  // Con 2 inscriptos el máximo de rondas es 1: no deja empezar con 2.
  await expect(page.getByTestId('rounds-suggestion')).toContainText('Sugerencia para 2 inscriptos: 1');
  await page.getByRole('button', { name: 'Empezar torneo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sí, empezar' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Hay demasiadas rondas' })).toBeVisible();
  await page.getByLabel('Rondas (1 a 20)').fill('1');
  await page.getByRole('button', { name: 'Guardar rondas' }).click();
  await expect(page.getByTestId('tournament-rounds')).toHaveText('1 ronda');

  // Saca a una persona (con confirmación) y la inscripción se puede cerrar.
  await page.getByRole('button', { name: `Sacar a ${beto.name} del torneo` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sí, sacar' }).click();
  await expect(players).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Empezar torneo' })).toBeDisabled();
  await page.getByRole('button', { name: 'Cerrar inscripción' }).click();
  await expect(page.getByTestId('tournament-status')).toHaveText('Inscripción cerrada');

  // Con la inscripción cerrada, quien entra por el link no puede inscribirse.
  await beto.page.reload();
  await expect(beto.page.getByText('La inscripción está cerrada.').first()).toBeVisible();
  await expect(beto.page.getByRole('button', { name: 'Inscribirme' })).toHaveCount(0);

  // Reabrir, volver a sumar a Beto y empezar.
  await page.getByRole('button', { name: 'Reabrir inscripción' }).click();
  await beto.page.reload();
  await beto.page.getByRole('button', { name: 'Inscribirme' }).click();
  await expect(beto.page.getByText('Estás inscripto en este torneo.')).toBeVisible();
  await page.reload();
  await expect(players).toHaveCount(2);
  await page.getByRole('button', { name: 'Empezar torneo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sí, empezar' }).click();
  await expect(page.getByTestId('tournament-status')).toHaveText('Empezado');
  await expect(page.getByText('El torneo empezó.')).toBeVisible();
  await expect(page.getByTestId('organizer-panel')).toHaveCount(0);

  // Aparece en la lista pública, sin cuenta.
  await guest.page.goto('/tournaments');
  const item = guest.page.getByTestId('tournament-item').filter({ hasText: tournamentName });
  await expect(item).toContainText('Suizo');
  await expect(item).toContainText('Empezado');
  await expect(item).toContainText('2 inscriptos');
  await item.getByRole('link', { name: tournamentName }).click();
  await expect(guest.page).toHaveURL(url);

  for (const seat of [organizer, ana, beto, guest]) await seat.context.close();
});

test('un torneo americano se crea con vueltas y crear pide cuenta', async ({ browser }, info) => {
  const guest = await newSeat(browser, info, 'invitado', false);
  await guest.page.goto('/tournaments/new');
  await expect(guest.page.getByText('Para crear un torneo tenés que ingresar.')).toBeVisible();
  await guest.page.goto('/tournaments');
  await expect(guest.page.getByRole('link', { name: 'Crear torneo' })).toBeVisible();

  const organizer = await newSeat(browser, info, 'org');
  const page = organizer.page;
  await page.goto('/tournaments/new');
  await page.getByLabel('Nombre del torneo (3 a 60 caracteres)').fill('ab');
  await page.getByRole('button', { name: 'Crear torneo' }).click();
  await expect(page.getByText('El nombre tiene que tener de 3 a 60 caracteres')).toBeVisible();
  await page.getByLabel('Nombre del torneo (3 a 60 caracteres)').fill(`Liga ${organizer.name}`);
  await page.getByLabel('Americano').check();
  await page.getByLabel('2 vueltas').check();
  await page.getByRole('button', { name: 'Crear torneo' }).click();
  await expect(page).toHaveURL(/\/tournaments\/[A-Za-z0-9_-]+$/);
  await expect(page.getByTestId('tournament-rounds')).toHaveText('2 vueltas');
  // El torneo es siempre con reloj: no se ofrece correspondencia.
  await page.goto('/tournaments/new');
  await expect(page.getByRole('button', { name: 'Por correspondencia' })).toHaveCount(0);

  for (const seat of [guest, organizer]) await seat.context.close();
});
