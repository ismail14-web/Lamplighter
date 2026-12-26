import "server-only";
import { and, eq, lt, sql } from "drizzle-orm";
import { getDb } from "../db";
import { publish } from "../live";
import { checks, hourly, sessions, users, type Monitor } from "../schema";
import { alertUser } from "./notify";
import { claimDue, look, record } from "./run";

const AT_ONCE = 25;
const store = globalThis as unknown as { __lampRound?: NodeJS.Timeout };

/** Checks one site now, saves the outcome and tells everyone who should know. */
export async function visit(m: Monitor) {
  const result = await look(m);
  const db = await getDb();
  const out = await record(db, m.id, result);
  if (!out) return;
  await publish(m.userId, { type: "check", monitorId: m.id });
  if (out.alert) {
    await publish(m.userId, { type: out.alert.type as "down" | "up", monitorId: m.id, name: m.name });
    // Not awaited: a slow chat service must not hold up the round.
    alertUser(db, m.userId, out.alert).catch((e) => console.error(`Could not send alerts for ${m.id}`, e));
  }
}

export async function tidy(now = Date.now()) {
  const db = await getDb();
  const ago = (days: number) => new Date(now - days * 86_400_000);
  await db.delete(checks).where(lt(checks.at, ago(8)));
  await db.delete(hourly).where(lt(hourly.hour, ago(400)));
  await db.delete(sessions).where(lt(sessions.expiresAt, sql`now()`));
  // Demo visitors and everything they made disappear after a day.
  await db.delete(users).where(and(eq(users.demo, true), lt(users.createdAt, ago(1))));
}

/** The lamplighter's round: once a second, visit whoever is due. */
export function startRound() {
  if (store.__lampRound) return;
  let busy = 0;
  let claiming = false;
  let tidied = 0;
  store.__lampRound = setInterval(async () => {
    if (claiming) return;
    claiming = true;
    try {
      const due = await claimDue(await getDb(), AT_ONCE - busy);
      for (const m of due) {
        busy++;
        visit(m)
          .catch((e) => console.error(`Could not finish checking ${m.id}`, e))
          .finally(() => busy--);
      }
      if (Date.now() - tidied > 3_600_000) {
        tidied = Date.now();
        await tidy();
      }
    } catch (e) {
      console.error("The round was interrupted; trying again", e);
    } finally {
      claiming = false;
    }
  }, 1000);
}
