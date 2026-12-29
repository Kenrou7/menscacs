import { isDeletedUserName } from '../account/username';
import type { TimeControl } from '../clock/time-control';
import type { LiveGameView } from './types';

/** Una cuenta eliminada no deja nombre en el PGN. */
const pgnName = (username: string | undefined): string =>
  username === undefined || isDeletedUserName(username) ? '?' : username;

/** Largo máximo de las líneas de jugadas; el estándar PGN pide 80 como tope. */
const MAX_LINE = 80;

const escapeValue = (value: string): string => value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

/** `YYYY.MM.DD` en UTC; sin fecha de fin (partida sin terminar) el estándar usa signos de pregunta. */
function pgnDate(endedAt: number | null): string {
  if (endedAt === null) return '????.??.??';
  return new Date(endedAt).toISOString().slice(0, 10).replace(/-/g, '.');
}

function pgnResult(view: LiveGameView): string {
  if (view.status !== 'finished' || !view.result) return '*';
  if (view.result.winner === 'white') return '1-0';
  if (view.result.winner === 'black') return '0-1';
  return '1/2-1/2';
}

function termination(view: LiveGameView): string {
  if (view.status === 'aborted') return 'abandoned';
  if (view.result?.reason === 'timeout') return 'time forfeit';
  return 'normal';
}

/** `H:MM:SS`, truncado a segundos: así lo leen lichess y chess.com en `[%clk]`. */
function clk(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** `-` en correspondencia: el estándar no tiene una forma para días por jugada. */
function timeControlTag(timeControl: TimeControl): string {
  return timeControl.kind === 'clock' ? `${timeControl.baseMinutes * 60}+${timeControl.incrementSeconds}` : '-';
}

/** Corta en líneas de hasta `MAX_LINE` caracteres sin partir ningún token. */
function wrap(tokens: readonly string[]): string {
  const lines: string[] = [];
  let line = '';
  for (const token of tokens) {
    if (line !== '' && line.length + 1 + token.length > MAX_LINE) {
      lines.push(line);
      line = token;
    } else {
      line = line === '' ? token : `${line} ${token}`;
    }
  }
  if (line !== '') lines.push(line);
  return lines.join('\n');
}

/**
 * PGN de una partida: encabezados estándar más el reloj de cada jugada.
 * `options.site` es el link público de la partida. Es pura: no lee reloj ni red.
 */
export function gamePgn(view: LiveGameView, options: { site: string }): string {
  const result = pgnResult(view);
  const headers: [string, string][] = [
    ['Event', 'Menscacs'],
    ['Site', options.site],
    ['Date', pgnDate(view.endedAt)],
    ['Round', '-'],
    ['White', pgnName(view.players.white?.username)],
    ['Black', pgnName(view.players.black?.username)],
    ['Result', result],
  ];
  if (view.players.white) headers.push(['WhiteElo', String(view.players.white.elo)]);
  if (view.players.black) headers.push(['BlackElo', String(view.players.black.elo)]);
  headers.push(['TimeControl', timeControlTag(view.timeControl)], ['Termination', termination(view)]);

  const withClock = view.timeControl.kind === 'clock';
  const tokens: string[] = [];
  view.moves.forEach((move, index) => {
    const number = Math.floor(index / 2) + 1;
    // Tras un comentario las negras repiten el número (`1...`), como exportan los demás sitios.
    // Número, jugada y reloj van juntos para que un corte de línea no los separe.
    const prefix = index % 2 === 0 ? `${number}.` : `${number}...`;
    tokens.push(withClock ? `${prefix} ${move.san} {[%clk ${clk(move.clockMs)}]}` : `${prefix} ${move.san}`);
  });
  tokens.push(result);

  const head = headers.map(([name, value]) => `[${name} "${escapeValue(value)}"]`).join('\n');
  return `${head}\n\n${wrap(tokens)}\n`;
}
