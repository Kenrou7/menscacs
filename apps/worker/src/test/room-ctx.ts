import type { RoomContext, RoomSocket } from '../game/room';
import type { ServerMessage } from '@menscacs/core';

export class FakeSocket implements RoomSocket {
  readonly sent: string[] = [];
  closed = false;
  private attachment: unknown = null;

  send(data: string): void {
    this.sent.push(data);
  }

  serializeAttachment(value: unknown): void {
    this.attachment = JSON.parse(JSON.stringify(value));
  }

  deserializeAttachment(): unknown {
    return this.attachment;
  }

  close(): void {
    this.closed = true;
  }

  /** Mensajes recibidos, ya leídos. */
  get messages(): ServerMessage[] {
    return this.sent.map((text) => JSON.parse(text) as ServerMessage);
  }

  get last(): ServerMessage | undefined {
    return this.messages.at(-1);
  }
}

/** Contexto de Durable Object en memoria: storage, alarma y sockets aceptados. */
export class FakeContext implements RoomContext {
  readonly data = new Map<string, unknown>();
  readonly sockets: FakeSocket[] = [];
  /** Alarma vigente; null si no hay. */
  alarm: number | null = null;
  /** Historial de lo que se programó (null = se borró). */
  readonly alarmHistory: (number | null)[] = [];

  storage = {
    get: <T>(key: string): Promise<T | undefined> => {
      const value = this.data.get(key);
      // El storage real clona al guardar: se simula para que un objeto mutado no se filtre.
      return Promise.resolve(value === undefined ? undefined : (JSON.parse(JSON.stringify(value)) as T));
    },
    put: (key: string, value: unknown): Promise<void> => {
      this.data.set(key, JSON.parse(JSON.stringify(value)));
      return Promise.resolve();
    },
    setAlarm: (time: number): Promise<void> => {
      this.alarm = time;
      this.alarmHistory.push(time);
      return Promise.resolve();
    },
    deleteAlarm: (): Promise<void> => {
      this.alarm = null;
      this.alarmHistory.push(null);
      return Promise.resolve();
    },
  };

  acceptWebSocket(ws: RoomSocket): void {
    this.sockets.push(ws as FakeSocket);
  }

  getWebSockets(): RoomSocket[] {
    return this.sockets.filter((socket) => !socket.closed);
  }
}
