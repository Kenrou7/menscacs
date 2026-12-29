import { deletedUserName, viewOf, type LiveGameState, type LiveGameView } from '@menscacs/core';
import { deletedAmong } from '../deleted';

/**
 * La vista de la partida con las cuentas eliminadas ocultas. La sala guarda el nombre de cuando empezó la
 * partida; acá se reemplaza por la marca de "usuario eliminado". Se consulta D1 al cargar o conectar, al
 * terminar la partida y la primera vez que despierta la sala; las jugadas usan lo recordado (sin escrituras
 * ni lecturas por jugada).
 */
export class DeletedNames {
  private deleted: Set<string> | null = null;

  constructor(private readonly db: D1Database) {}

  async view(state: LiveGameState, now: number, refresh: boolean): Promise<LiveGameView> {
    const view = viewOf(state, now);
    const white = state.players.white;
    const black = state.players.black;
    const ids = [white?.userId, black?.userId].filter((id): id is string => id !== undefined);
    if (ids.length === 0) return view;
    const over = state.status === 'finished' || state.status === 'aborted';
    if (refresh || over || this.deleted === null) {
      try {
        this.deleted = await deletedAmong(this.db, ids);
      } catch (error) {
        // Mostrar el nombre guardado es mejor que no mostrar la partida.
        console.error('game: no se pudo consultar las cuentas eliminadas', state.id, error);
        return view;
      }
    }
    const hidden = (id: string | undefined): boolean => id !== undefined && this.deleted?.has(id) === true;
    const players = { ...view.players };
    if (players.white && hidden(white?.userId)) players.white = { ...players.white, username: deletedUserName() };
    if (players.black && hidden(black?.userId)) players.black = { ...players.black, username: deletedUserName() };
    return { ...view, players };
  }
}
