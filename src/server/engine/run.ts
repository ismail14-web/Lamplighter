import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db";
import { checks, hourly, incidents, monitors, type Monitor } from "../schema";
import type { Alert } from "./notify";
import { practiceProbe } from "./practice";
import { probe, type Result } from "./probe";
import { judge, RECHECK_S } from "./verdict";

/**
 * Takes the sites that are due and books their next visit in the same step.
 * SKIP LOCKED lets several copies of the app share the round without ever
 * checking the same site twice.
 */
export async function claimDue(db: Db, limit: number, now = new Date()): Promise<Monitor[]> {
  if (limit <= 0) return [];
  const at = sql`${now.toISOString()}::timestamptz`;
  return db
    .update(monitors)
    .set({ nextCheckAt: sql`${at} + make_interval(secs => ${monitors.intervalS})` })
    .where(sql`${monitors.id} in (select id from monitors where not paused and next_check_at <= ${at} order by next_check_at limit ${limit} for update skip locked)`)
    .returning();
}

export const look = (m: Monitor): Promise<Result> => (m.practice ? Promise.resolve(practiceProbe(m.id, m.practice)) : probe(m));

export type Outcome = { monitor: Monitor; alert: Alert | null };

/** Saves a result and opens or closes an incident, all or nothing. */
export async function record(db: Db, id: string, r: Result, at = new Date()): Promise<Outcome | null> {
  return db.transaction(async (tx) => {
    const [m] = await tx.select().from(monitors).where(eq(monitors.id, id)).for("update");
    // Deleted or paused while we were looking.
    if (!m || m.paused) return null;
    const v = judge(m, r, m.slowMs, at);
    await tx.insert(checks).values({ monitorId: id, at, ok: r.ok, ms: r.ms, status: r.status, error: r.error });
    const hour = new Date(Math.floor(at.getTime() / 3_600_000) * 3_600_000);
    const good = r.ok ? r.ms : 0;
    await tx
      .insert(hourly)
      .values({ monitorId: id, hour, checks: 1, fails: r.ok ? 0 : 1, sumMs: good, maxMs: good })
      .onConflictDoUpdate({
        target: [hourly.monitorId, hourly.hour],
        set: { checks: sql`${hourly.checks} + 1`, fails: sql`${hourly.fails} + ${r.ok ? 0 : 1}`, sumMs: sql`${hourly.sumMs} + ${good}`, maxMs: sql`greatest(${hourly.maxMs}, ${good})` },
      });
    const [monitor] = await tx
      .update(monitors)
      .set({
        state: v.state,
        stateSince: v.stateSince,
        failStreak: v.failStreak,
        failingSince: v.failingSince,
        lastCheckAt: at,
        lastMs: r.ms,
        lastError: r.error,
        ...(r.certExpiresAt ? { certExpiresAt: r.certExpiresAt } : {}),
        ...(v.recheck ? { nextCheckAt: new Date(at.getTime() + RECHECK_S * 1000) } : {}),
      })
      .where(eq(monitors.id, id))
      .returning();

    let alert: Alert | null = null;
    if (v.event === "down") {
      const cause = r.error ?? "It stopped answering";
      const made = await tx.insert(incidents).values({ monitorId: id, startedAt: v.stateSince, cause }).onConflictDoNothing().returning();
      if (made.length) alert = { type: "down", site: m.name, url: m.url, cause, startedAt: v.stateSince, at };
    } else if (v.event === "up") {
      const [done] = await tx.update(incidents).set({ resolvedAt: at }).where(and(eq(incidents.monitorId, id), isNull(incidents.resolvedAt))).returning();
      if (done) alert = { type: "up", site: m.name, url: m.url, cause: done.cause, startedAt: done.startedAt, at };
    }
    return { monitor, alert };
  });
}
