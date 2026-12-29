/** Espera sin cambios antes de enviar: así una tanda de jugadas es una sola escritura y no una por jugada. */
export const ANALYSIS_SAVE_DELAY_MS = 2000;

export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

/** El reloj se inyecta para que los tests lo controlen. */
export interface Timers {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface AutosaveOptions<T> {
  delayMs: number;
  /** Envía el valor; devuelve si el servidor lo aceptó. `keepalive` es para cuando la página se está yendo. */
  save: (value: T, options: { keepalive: boolean }) => Promise<boolean>;
  timers: Timers;
  onStatus: (status: SaveStatus) => void;
}

export interface Autosave<T> {
  /** Anota el último valor y reinicia la espera. */
  change(value: T): void;
  /** Envía ya lo que esté pendiente (por ejemplo al salir de la página). */
  flush(): void;
  /** Envía lo pendiente y deja de aceptar cambios ni avisar estados. */
  dispose(): void;
}

/**
 * Agrupa cambios: manda solo el último valor tras `delayMs` sin cambios, con un envío a la vez.
 * Lo que cambia mientras se envía sale cuando termina el anterior. Si un envío falla el valor
 * queda pendiente, y se reintenta con el próximo cambio o `flush`, sin bucles de reintento.
 */
export function createAutosave<T>(options: AutosaveOptions<T>): Autosave<T> {
  const { delayMs, save, timers, onStatus } = options;
  let pending: { value: T } | null = null;
  let timer: unknown = null;
  let inFlight = false;
  let disposed = false;

  const report = (status: SaveStatus): void => {
    if (!disposed) onStatus(status);
  };

  function cancelTimer(): void {
    if (timer === null) return;
    timers.clearTimeout(timer);
    timer = null;
  }

  async function send(keepalive: boolean): Promise<void> {
    cancelTimer();
    if (inFlight || pending === null) return;
    const sent = pending;
    pending = null;
    inFlight = true;
    report('saving');
    let ok: boolean;
    try {
      ok = await save(sent.value, { keepalive });
    } finally {
      inFlight = false;
    }
    // `pending` puede haber cambiado mientras se enviaba: eso es más nuevo que lo que falló.
    const newer = (pending as { value: T } | null) !== null;
    if (!ok && !newer) pending = sent;
    report(ok ? (newer ? 'pending' : 'saved') : 'error');
    if (newer && timer === null) void send(false);
  }

  function schedule(): void {
    cancelTimer();
    timer = timers.setTimeout(() => {
      timer = null;
      void send(false);
    }, delayMs);
  }

  return {
    change(value) {
      if (disposed) return;
      pending = { value };
      report('pending');
      schedule();
    },
    flush() {
      void send(true);
    },
    dispose() {
      // Primero se marca, para que el envío final no avise de estados a quien ya se fue.
      disposed = true;
      void send(true);
    },
  };
}
