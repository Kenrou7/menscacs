import type { Deps, Env } from '../env';
import { TournamentRoom } from '../tournaments/room';
import { FakeContext } from './room-ctx';

/**
 * Namespace de Durable Objects en memoria: una `TournamentRoom` por nombre. El `/ws` no se atiende
 * (WebSocketPair no existe en Node): se registran los headers y se responde 200.
 */
export function createTournamentNamespace(getEnv: () => Env, deps: Deps) {
  const rooms = new Map<string, { room: TournamentRoom; ctx: FakeContext }>();
  const wsHeaders: Headers[] = [];

  function roomFor(name: string): { room: TournamentRoom; ctx: FakeContext } {
    let entry = rooms.get(name);
    if (!entry) {
      const ctx = new FakeContext();
      entry = { room: new TournamentRoom(ctx, getEnv(), deps), ctx };
      rooms.set(name, entry);
    }
    return entry;
  }

  const namespace = {
    idFromName: (name: string) => ({ name, toString: () => name }),
    get: (id: { name: string }) => ({
      fetch: async (input: string, init?: RequestInit): Promise<Response> => {
        const request = new Request(input, init);
        if (new URL(request.url).pathname === '/ws') {
          wsHeaders.push(request.headers);
          return new Response('ws', { status: 200 });
        }
        return roomFor(id.name).room.fetch(request);
      },
    }),
  };
  return { namespace: namespace as unknown as DurableObjectNamespace, roomFor, rooms, wsHeaders };
}
