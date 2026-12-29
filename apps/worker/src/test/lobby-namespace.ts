import type { Deps, Env } from '../env';
import { Lobby } from '../lobby/lobby';
import { FakeContext } from './room-ctx';

/**
 * Namespace del lobby en memoria: un solo `Lobby` con su contexto falso. El `/ws` no se atiende
 * (WebSocketPair no existe en Node): se registran los headers recibidos y se responde 200.
 * El `Lobby` se crea recién en el primer uso porque el entorno se arma después que el namespace.
 */
export function createLobbyNamespace(getEnv: () => Env, deps: Deps) {
  const ctx = new FakeContext();
  let instance: Lobby | undefined;
  const lobby = (): Lobby => (instance ??= new Lobby(ctx, getEnv(), deps));
  const wsHeaders: Headers[] = [];

  const namespace = {
    idFromName: (name: string) => ({ name, toString: () => name }),
    get: () => ({
      fetch: async (input: string, init?: RequestInit): Promise<Response> => {
        const request = new Request(input, init);
        if (new URL(request.url).pathname === '/ws') {
          wsHeaders.push(request.headers);
          return new Response('ws', { status: 200 });
        }
        return lobby().fetch(request);
      },
    }),
  };
  return { namespace: namespace as unknown as DurableObjectNamespace, lobby, ctx, wsHeaders };
}
