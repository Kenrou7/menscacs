import { describe, expect, it } from 'vitest';
import { matchRoute } from './routes';

describe('matchRoute', () => {
  it.each([
    ['/', 'home', {}],
    ['/play', 'play', {}],
    ['/challenge/abc', 'challenge', { id: 'abc' }],
    ['/game/42', 'game', { id: '42' }],
    ['/game/42/analysis', 'analysis', { id: '42' }],
    ['/tournaments', 'tournaments', {}],
    ['/tournaments/new', 'tournamentNew', {}],
    ['/tournaments/t1', 'tournament', { id: 't1' }],
    ['/player/ana_01', 'player', { username: 'ana_01' }],
    ['/settings', 'settings', {}],
    ['/login', 'login', {}],
    ['/onboarding', 'onboarding', {}],
    ['/privacy', 'privacy', {}],
    ['/board', 'board', {}],
  ])('%s es %s', (path, name, params) => {
    expect(matchRoute(path)).toEqual({ name, params });
  });

  it('tolera la barra final', () => {
    expect(matchRoute('/play/').name).toBe('play');
    expect(matchRoute('/game/42/analysis/')).toEqual({ name: 'analysis', params: { id: '42' } });
  });

  it('decodifica los parámetros', () => {
    expect(matchRoute('/player/a%20b').params).toEqual({ username: 'a b' });
  });

  it.each(['/nada', '/game', '/game/1/otra', '/play/extra', '/player/%E0%A4%A', '/tournaments/1/2'])(
    '%s no existe',
    (path) => {
      expect(matchRoute(path)).toEqual({ name: 'notFound', params: {} });
    },
  );
});
