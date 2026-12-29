import type { ServerMessage } from '@menscacs/core';
import { describe, expect, it } from 'vitest';
import {
  createConnection,
  gameSocketUrl,
  lobbySocketUrl,
  parseServerMessage,
  type ConnectionStatus,
  type SocketHandlers,
  type Timers,
} from './connection';

class FakeSocket {
  sent: string[] = [];
  closed = false;
  constructor(
    readonly url: string,
    readonly handlers: SocketHandlers,
  ) {}
}

function setup(delays?: readonly number[]) {
  const sockets: FakeSocket[] = [];
  const statuses: ConnectionStatus[] = [];
  const messages: ServerMessage[] = [];
  const pending = new Map<number, { callback: () => void; ms: number }>();
  let nextId = 1;
  const timers: Timers = {
    setTimeout: (callback, ms) => {
      const id = nextId++;
      pending.set(id, { callback, ms });
      return id;
    },
    clearTimeout: (handle) => void pending.delete(handle as number),
  };
  const connection = createConnection({
    url: 'ws://x/ws',
    timers,
    ...(delays ? { delays } : {}),
    connect: (url, handlers) => {
      const socket = new FakeSocket(url, handlers);
      sockets.push(socket);
      return {
        send: (data) => socket.sent.push(data),
        close: () => {
          socket.closed = true;
        },
      };
    },
    parse: parseServerMessage,
    onStatus: (s) => statuses.push(s),
    onMessage: (m) => messages.push(m),
  });
  /** Dispara el único temporizador pendiente. */
  const fire = (): number => {
    const [id, entry] = [...pending.entries()][0] ?? [];
    if (id === undefined || !entry) throw new Error('sin temporizador');
    pending.delete(id);
    entry.callback();
    return entry.ms;
  };
  return { connection, sockets, statuses, messages, pending, fire };
}

const STATE = JSON.stringify({ type: 'state', game: { id: 'g' } });

describe('createConnection', () => {
  it('abre y pasa a open; entrega los mensajes entendibles', () => {
    const { sockets, statuses, messages } = setup();
    expect(sockets).toHaveLength(1);
    sockets[0]?.handlers.onOpen();
    sockets[0]?.handlers.onMessage(STATE);
    sockets[0]?.handlers.onMessage('no es json');
    sockets[0]?.handlers.onMessage(JSON.stringify({ type: 'error', code: 'illegal_move' }));
    expect(statuses).toEqual(['open']);
    expect(messages).toEqual([
      { type: 'state', game: { id: 'g' } },
      { type: 'error', code: 'illegal_move' },
    ]);
  });

  it('manda mensajes solo con la conexión abierta', () => {
    const { connection, sockets } = setup();
    expect(connection.send({ type: 'resign' })).toBe(false);
    sockets[0]?.handlers.onOpen();
    expect(connection.send({ type: 'resign' })).toBe(true);
    expect(sockets[0]?.sent).toEqual(['{"type":"resign"}']);
  });

  it('al cortarse reconecta con espera creciente y con tope', () => {
    const { sockets, statuses, fire } = setup([500, 1000, 2000]);
    sockets[0]?.handlers.onOpen();
    sockets[0]?.handlers.onClose();
    expect(statuses).toEqual(['open', 'reconnecting']);
    expect(fire()).toBe(500);
    expect(sockets).toHaveLength(2);
    // El segundo intento falla sin llegar a abrir.
    sockets[1]?.handlers.onClose();
    expect(fire()).toBe(1000);
    sockets[2]?.handlers.onClose();
    expect(fire()).toBe(2000);
    sockets[3]?.handlers.onClose();
    expect(fire()).toBe(2000);
    expect(sockets).toHaveLength(5);
  });

  it('al reabrir vuelve a open y reinicia la espera', () => {
    const { sockets, statuses, fire } = setup([500, 1000]);
    sockets[0]?.handlers.onClose();
    fire();
    sockets[1]?.handlers.onClose();
    fire();
    sockets[2]?.handlers.onOpen();
    expect(statuses.at(-1)).toBe('open');
    sockets[2]?.handlers.onClose();
    expect(fire()).toBe(500);
  });

  it('close() no reconecta y cierra el socket', () => {
    const { connection, sockets, statuses, pending } = setup();
    sockets[0]?.handlers.onOpen();
    connection.close();
    expect(sockets[0]?.closed).toBe(true);
    expect(statuses.at(-1)).toBe('closed');
    sockets[0]?.handlers.onClose();
    expect(pending.size).toBe(0);
    expect(connection.send({ type: 'resign' })).toBe(false);
  });

  it('close() durante la espera cancela el reintento', () => {
    const { connection, sockets, pending } = setup();
    sockets[0]?.handlers.onClose();
    expect(pending.size).toBe(1);
    connection.close();
    expect(pending.size).toBe(0);
    expect(sockets).toHaveLength(1);
  });

  it('ignora eventos de un socket que ya no es el actual', () => {
    const { sockets, messages, fire } = setup();
    sockets[0]?.handlers.onClose();
    fire();
    sockets[0]?.handlers.onMessage(STATE);
    sockets[0]?.handlers.onClose();
    expect(messages).toEqual([]);
    expect(sockets).toHaveLength(2);
  });
});

describe('parseServerMessage', () => {
  it('descarta lo que no tiene la forma esperada', () => {
    expect(parseServerMessage('null')).toBeNull();
    expect(parseServerMessage('{"type":"state"}')).toBeNull();
    expect(parseServerMessage('{"type":"error","code":3}')).toBeNull();
    expect(parseServerMessage('{"type":"otro"}')).toBeNull();
  });
});

describe('gameSocketUrl', () => {
  it('usa ws o wss según la página', () => {
    expect(gameSocketUrl('abc', { protocol: 'http:', host: 'localhost:5173' })).toBe('ws://localhost:5173/api/games/abc/ws');
    expect(gameSocketUrl('a b', { protocol: 'https:', host: 'x.dev' })).toBe('wss://x.dev/api/games/a%20b/ws');
  });

  it('el lobby usa el mismo origen', () => {
    expect(lobbySocketUrl({ protocol: 'https:', host: 'x.dev' })).toBe('wss://x.dev/api/lobby/ws');
  });
});
