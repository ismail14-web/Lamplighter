import "server-only";
import { EventEmitter } from "node:events";
import { connection } from "./db";

export type LiveEvent = { type: "check" | "change"; monitorId: string } | { type: "down" | "up"; monitorId: string; name: string };

const store = globalThis as unknown as { __lampBus?: EventEmitter; __lampListen?: Promise<unknown> };
const bus = (store.__lampBus ??= new EventEmitter().setMaxListeners(0));

/** Tells a user's open dashboards that something happened. */
export async function publish(userId: string, event: LiveEvent) {
  const { pg } = await connection();
  // With real Postgres, go through it so every running copy of the app hears.
  if (pg) await pg.notify("lamplighter", JSON.stringify({ userId, event }));
  else bus.emit(userId, event);
}

export async function subscribe(userId: string, fn: (e: LiveEvent) => void) {
  const { pg } = await connection();
  if (pg) {
    store.__lampListen ??= pg.listen("lamplighter", (text) => {
      const m = JSON.parse(text) as { userId: string; event: LiveEvent };
      bus.emit(m.userId, m.event);
    });
    await store.__lampListen;
  }
  bus.on(userId, fn);
  return () => void bus.off(userId, fn);
}
