import type { Deps, Env } from '../env';
import { GameRoom } from '../game/room';
import { FakeContext } from './room-ctx';

export interface ForwardedCall {
  name: string;
  method: string;
  path: string;
  headers: Headers;
}

/**
 * Namespace de Durable Objects en memoria: una `GameRoom` por nombre, con su contexto falso.
 * `/ws` de una partida existente no se atiende (WebSocketPair no existe en Node): se registra
 * la llamada y se responde 200 con texto.
 */
export function createGameNamespace(getEnv: () => Env, deps: Deps) {
  const rooms = new Map<string, { room: GameRoom; ctx: FakeContext }>();
  const calls: ForwardedCall[] = [];

  function roomFor(name: string): { room: GameRoom; ctx: FakeContext } {
    let entry = rooms.get(name);
    if (!entry) {
      const ctx = new FakeContext();
      entry = { room: new GameRoom(ctx, getEnv(), deps), ctx };
      rooms.set(name, entry);
    }
    return entry;
  }

  const namespace = {
    idFromName: (name: string) => ({ name, toString: () => name }),
    get: (id: { name: string }) => ({
      fetch: async (input: string, init?: RequestInit): Promise<Response> => {
        const request = new Request(input, init);
        calls.push({ name: id.name, method: request.method, path: new URL(request.url).pathname, headers: request.headers });
        if (new URL(request.url).pathname === '/ws' && rooms.get(id.name)?.ctx.data.has('game')) return new Response('ws', { status: 200 });
        return roomFor(id.name).room.fetch(request);
      },
    }),
  };
  return { namespace: namespace as unknown as DurableObjectNamespace, calls, roomFor, rooms };
}
