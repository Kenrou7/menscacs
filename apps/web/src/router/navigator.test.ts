import { describe, expect, it } from 'vitest';
import { createNavigator } from './navigator';

/** Entorno falso: lleva la URL y anota cada `pushState` y cada aviso. */
function setup(start = '/play') {
  const env = { url: start, pushed: [] as string[], notified: 0 };
  const navigator = createNavigator({
    location: () => env.url,
    pushState: (path) => {
      env.url = path;
      env.pushed.push(path);
    },
    notify: () => {
      env.notified += 1;
    },
  });
  /** El usuario toca "atrás": el navegador cambia la URL y dispara `popstate`. */
  const back = (to: string): void => {
    env.url = to;
    navigator.popstate();
  };
  return { env, navigator, back };
}

describe('sin guard', () => {
  it('navega, avisa y no repite la entrada del historial si la ruta es la misma', () => {
    const { env, navigator } = setup();
    navigator.navigate('/tournaments');
    navigator.navigate('/tournaments');
    expect(env.pushed).toEqual(['/tournaments']);
    expect(env.notified).toBe(2);
  });

  it('atrás y adelante solo avisan', () => {
    const { env, back } = setup();
    back('/');
    expect(env).toMatchObject({ url: '/', pushed: [], notified: 1 });
  });
});

describe('con guard', () => {
  it('navegar no cambia de página y avisa del destino', () => {
    const { env, navigator } = setup();
    const blocked: string[] = [];
    navigator.block((to) => blocked.push(to));
    navigator.navigate('/tournaments');
    expect(blocked).toEqual(['/tournaments']);
    expect(env).toMatchObject({ url: '/play', pushed: [], notified: 0 });
  });

  it('con `force` navega igual', () => {
    const { env, navigator } = setup();
    navigator.block(() => {
      throw new Error('no debería frenar');
    });
    navigator.navigate('/play', { force: true });
    navigator.navigate('/', { force: true });
    expect(env).toMatchObject({ url: '/', notified: 2 });
  });

  it('atrás devuelve la URL guardada antes de avisar y no notifica a la página', () => {
    const { env, navigator, back } = setup('/challenge/abc');
    const seen: { url: string; to: string }[] = [];
    navigator.block((to) => seen.push({ url: env.url, to }));
    back('/play');
    // Cuando se llama al guard la URL ya volvió a la de la partida.
    expect(seen).toEqual([{ url: '/challenge/abc', to: '/play' }]);
    expect(env).toMatchObject({ url: '/challenge/abc', pushed: ['/challenge/abc'], notified: 0 });
  });

  it('la URL guardada es la última a la que se llegó, no la de cuando se instaló el guard', () => {
    const { env, navigator, back } = setup('/');
    navigator.navigate('/challenge/abc');
    navigator.block(() => undefined);
    back('/');
    expect(env.url).toBe('/challenge/abc');
  });

  it('al liberarlo vuelve a navegar con normalidad', () => {
    const { env, navigator, back } = setup();
    const release = navigator.block(() => undefined);
    release();
    navigator.navigate('/settings');
    back('/');
    expect(env).toMatchObject({ url: '/', pushed: ['/settings'], notified: 2 });
  });

  it('liberar un guard viejo no suelta el nuevo', () => {
    const { env, navigator } = setup();
    const releaseOld = navigator.block(() => undefined);
    const blocked: string[] = [];
    navigator.block((to) => blocked.push(to));
    releaseOld();
    navigator.navigate('/settings');
    expect(blocked).toEqual(['/settings']);
    expect(env.url).toBe('/play');
  });
});
