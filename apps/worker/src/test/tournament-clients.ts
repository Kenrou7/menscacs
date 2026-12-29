import { expect } from 'vitest';
import type { TournamentView } from '@menscacs/core';
import { createApp } from './app';

export const BODY = {
  name: 'Copa de verano',
  system: 'swiss',
  rounds: 3,
  timeControl: { kind: 'clock', baseMinutes: 5, incrementSeconds: 0 },
  breakMinutes: 1,
  handicap: null,
};

export interface Reply {
  status: number;
  body: { ok: boolean; error?: string; id?: string; tournament?: TournamentView; tournaments?: { id: string }[] };
}

export async function reply(res: Response): Promise<Reply> {
  return { status: res.status, body: (await res.json()) as Reply['body'] };
}

/** Un navegador por usuario: cada uno con su cookie, sobre la misma base. */
export async function setup(names: string[] = ['org', 'ana', 'beto', 'carla']) {
  const app = createApp();
  const cookies: Record<string, string> = {};
  for (const name of names) cookies[name] = await app.loginAs(name);
  const as = (name: string) => ({
    get: async (path: string): Promise<Reply> => reply(await app.call(path, { headers: { cookie: cookies[name] ?? '' } })),
    post: async (path: string, body?: unknown, origin?: string | null): Promise<Reply> =>
      reply(
        await app.call(path, {
          method: 'POST',
          headers: { cookie: cookies[name] ?? '' },
          body: body === undefined ? undefined : JSON.stringify(body),
          ...(origin === undefined ? {} : { origin }),
        }),
      ),
  });
  const org = as('org');
  async function create(patch: Record<string, unknown> = {}): Promise<string> {
    const made = await org.post('/api/tournaments', { ...BODY, ...patch });
    expect(made.status).toBe(201);
    return made.body.id as string;
  }
  return { app, as, org, create, cookies };
}
