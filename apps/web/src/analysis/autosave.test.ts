import { describe, expect, it } from 'vitest';
import { ANALYSIS_SAVE_DELAY_MS, createAutosave, type SaveStatus, type Timers } from './autosave';

/** Reloj manual: `advance` dispara los temporizadores vencidos. */
function fakeTimers() {
  let now = 0;
  let nextHandle = 1;
  const scheduled = new Map<number, { at: number; callback: () => void }>();
  const timers: Timers = {
    setTimeout(callback, ms) {
      const handle = nextHandle++;
      scheduled.set(handle, { at: now + ms, callback });
      return handle;
    },
    clearTimeout(handle) {
      scheduled.delete(handle as number);
    },
  };
  return {
    timers,
    advance(ms: number): void {
      now += ms;
      for (const [handle, entry] of [...scheduled]) {
        if (entry.at > now) continue;
        scheduled.delete(handle);
        entry.callback();
      }
    },
    get active(): number {
      return scheduled.size;
    },
  };
}

/** Un `save` cuyas respuestas se resuelven a mano, para controlar cuándo termina cada envío. */
function fakeSave() {
  const calls: { value: string; keepalive: boolean }[] = [];
  const resolvers: ((ok: boolean) => void)[] = [];
  return {
    calls,
    save: (value: string, options: { keepalive: boolean }): Promise<boolean> => {
      calls.push({ value, keepalive: options.keepalive });
      return new Promise((resolve) => resolvers.push(resolve));
    },
    /** Termina el envío más viejo sin resolver. */
    async finish(ok = true): Promise<void> {
      resolvers.shift()?.(ok);
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}

function setup() {
  const clock = fakeTimers();
  const sender = fakeSave();
  const statuses: SaveStatus[] = [];
  const autosave = createAutosave<string>({
    delayMs: ANALYSIS_SAVE_DELAY_MS,
    save: sender.save,
    timers: clock.timers,
    onStatus: (status) => statuses.push(status),
  });
  return { clock, sender, statuses, autosave };
}

describe('createAutosave', () => {
  it('agrupa varios cambios seguidos en un solo envío con el último valor', async () => {
    const { clock, sender, statuses, autosave } = setup();
    autosave.change('a');
    clock.advance(1500);
    autosave.change('b');
    clock.advance(1500);
    autosave.change('c');
    clock.advance(1999);
    expect(sender.calls).toEqual([]);
    clock.advance(1);
    expect(sender.calls).toEqual([{ value: 'c', keepalive: false }]);
    await sender.finish();
    expect(statuses.at(-1)).toBe('saved');
    expect(statuses).toContain('saving');
    clock.advance(10_000);
    expect(sender.calls).toHaveLength(1);
  });

  it('un cambio durante un envío sale recién cuando el anterior termina', async () => {
    const { clock, sender, statuses, autosave } = setup();
    autosave.change('a');
    clock.advance(2000);
    autosave.change('b');
    clock.advance(2000);
    expect(sender.calls.map((call) => call.value)).toEqual(['a']);
    await sender.finish();
    expect(sender.calls.map((call) => call.value)).toEqual(['a', 'b']);
    await sender.finish();
    expect(statuses.at(-1)).toBe('saved');
  });

  it('un cambio durante el envío, antes de que venza su espera, mantiene el debounce', async () => {
    const { clock, sender, autosave } = setup();
    autosave.change('a');
    clock.advance(2000);
    autosave.change('b');
    await sender.finish();
    expect(sender.calls).toHaveLength(1);
    clock.advance(2000);
    expect(sender.calls.map((call) => call.value)).toEqual(['a', 'b']);
  });

  it('si el envío falla avisa el error y se reintenta con el próximo cambio', async () => {
    const { clock, sender, statuses, autosave } = setup();
    autosave.change('a');
    clock.advance(2000);
    await sender.finish(false);
    expect(statuses.at(-1)).toBe('error');
    clock.advance(10_000);
    expect(sender.calls).toHaveLength(1);
    autosave.change('b');
    expect(statuses.at(-1)).toBe('pending');
    clock.advance(2000);
    expect(sender.calls.map((call) => call.value)).toEqual(['a', 'b']);
    await sender.finish();
    expect(statuses.at(-1)).toBe('saved');
  });

  it('flush reenvía lo que falló', async () => {
    const { clock, sender, autosave } = setup();
    autosave.change('a');
    clock.advance(2000);
    await sender.finish(false);
    autosave.flush();
    expect(sender.calls.map((call) => call.value)).toEqual(['a', 'a']);
  });

  it('flush envía ya lo pendiente, con keepalive, y cancela la espera', () => {
    const { clock, sender, autosave } = setup();
    autosave.change('a');
    autosave.flush();
    expect(sender.calls).toEqual([{ value: 'a', keepalive: true }]);
    expect(clock.active).toBe(0);
  });

  it('flush sin nada pendiente no envía', () => {
    const { sender, autosave } = setup();
    autosave.flush();
    expect(sender.calls).toEqual([]);
  });

  it('dispose envía lo pendiente y después ignora cambios y no avisa estados', async () => {
    const { clock, sender, statuses, autosave } = setup();
    autosave.change('a');
    autosave.dispose();
    expect(sender.calls).toEqual([{ value: 'a', keepalive: true }]);
    const seen = statuses.length;
    autosave.change('b');
    clock.advance(5000);
    await sender.finish();
    expect(sender.calls).toHaveLength(1);
    expect(statuses).toHaveLength(seen);
  });
});
