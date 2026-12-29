import { describe, expect, it } from 'vitest';
import { TournamentError } from './errors';
import { seedPlayers } from './seeding';

describe('seedPlayers', () => {
  it('ordena por Elo descendente', () => {
    const order = seedPlayers([
      { id: 'a', elo: 1200 },
      { id: 'b', elo: 1900 },
      { id: 'c', elo: 1500 },
    ]);
    expect(order).toEqual(['b', 'c', 'a']);
  });

  it('respeta el orden de inscripción ante empates', () => {
    const order = seedPlayers([
      { id: 'a', elo: 1200 },
      { id: 'b', elo: 1500 },
      { id: 'c', elo: 1200 },
      { id: 'd', elo: 1500 },
      { id: 'e', elo: 1200 },
    ]);
    expect(order).toEqual(['b', 'd', 'a', 'c', 'e']);
  });

  it('rechaza ids repetidos y Elo inválido', () => {
    expect(() => seedPlayers([{ id: 'a', elo: 1 }, { id: 'a', elo: 2 }])).toThrow(TournamentError);
    expect(() => seedPlayers([{ id: 'a', elo: Number.NaN }])).toThrow(TournamentError);
  });
});
