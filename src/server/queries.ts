import { and, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { downtime } from "@/lib/numbers";
import { rows, type Db } from "./db";
import { checks, incidents, monitors, notes, users, type Incident, type Monitor } from "./schema";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ts = (ms: number) => sql`${new Date(ms).toISOString()}::timestamptz`;

/** One past check as the halo drawing needs it: [answered, milliseconds]. */
export type Beat = [ok: boolean, ms: number];
export type Site = Monitor & { recent: Beat[] };

export async function sitesOf(db: Db, userId: string): Promise<Site[]> {
  const list = await db.select().from(monitors).where(eq(monitors.userId, userId)).orderBy(monitors.createdAt, monitors.id);
  const recent = await rows<{ id: string; recent: Beat[] | string }>(
    db,
    sql`select m.id, (select coalesce(json_agg(json_build_array(c.ok, c.ms) order by c.at), '[]')
          from (select ok, ms, at from checks where monitor_id = m.id order by at desc limit 48) c) as recent
        from monitors m where m.user_id = ${userId}`,
  );
  const by = new Map(recent.map((r) => [r.id, typeof r.recent === "string" ? (JSON.parse(r.recent) as Beat[]) : r.recent]));
  return list.map((m) => ({ ...m, recent: by.get(m.id) ?? [] }));
}

export async function siteOf(db: Db, userId: string, id: string): Promise<Monitor | null> {
  if (!/^[\da-f-]{36}$/i.test(id)) return null;
  const [m] = await db.select().from(monitors).where(and(eq(monitors.id, id), eq(monitors.userId, userId)));
  return m ?? null;
}

export type Bucket = { t: number; checks: number; fails: number; ms: number | null };

/** Totals in equal steps, oldest first, with empty steps filled in. */
async function buckets(db: Db, ids: string[], from: number, step: number, n: number, raw = false): Promise<Map<string, Bucket[]>> {
  const out = new Map(ids.map((id) => [id, Array.from({ length: n }, (_, i): Bucket => ({ t: from + i * step, checks: 0, fails: 0, ms: null }))]));
  if (!ids.length) return out;
  const list = sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `);
  const slot = (col: string) => sql`floor((extract(epoch from ${sql.raw(col)}) * 1000 - ${sql.raw(String(from))}) / ${sql.raw(String(step))})::int`;
  const found = await rows<{ id: string; i: number; checks: number; fails: number; sum: number }>(
    db,
    raw
      ? sql`select monitor_id as id, ${slot("at")} as i, count(*)::int as checks, count(*) filter (where not ok)::int as fails, coalesce(sum(ms) filter (where ok), 0)::float8 as sum
            from checks where monitor_id in (${list}) and at >= ${ts(from)} group by 1, 2`
      : sql`select monitor_id as id, ${slot("hour")} as i, sum(checks)::int as checks, sum(fails)::int as fails, sum(sum_ms)::float8 as sum
            from hourly where monitor_id in (${list}) and hour >= ${ts(from)} group by 1, 2`,
  );
  for (const r of found) {
    const b = out.get(r.id)?.[Number(r.i)];
    if (!b) continue;
    const good = Number(r.checks) - Number(r.fails);
    Object.assign(b, { checks: Number(r.checks), fails: Number(r.fails), ms: good > 0 ? Math.round(Number(r.sum) / good) : null });
  }
  return out;
}

const RANGES = {
  "24h": { step: HOUR / 4, n: 96, raw: true },
  "7d": { step: 2 * HOUR, n: 84, raw: false },
  "30d": { step: 8 * HOUR, n: 90, raw: false },
} as const;
export type Range = keyof typeof RANGES;
export const isRange = (s: unknown): s is Range => typeof s === "string" && s in RANGES;

export async function series(db: Db, id: string, range: Range, now = Date.now()): Promise<Bucket[]> {
  const { step, n, raw } = RANGES[range];
  // Align to whole steps, so the last one is the current, unfinished step.
  const from = Math.floor(now / step) * step - (n - 1) * step;
  return (await buckets(db, [id], from, step, n, raw)).get(id)!;
}

/** Whole UTC days, oldest first, today last. */
export async function days(db: Db, ids: string[], n = 90, now = Date.now()) {
  return buckets(db, ids, Math.floor(now / DAY) * DAY - (n - 1) * DAY, DAY, n);
}

export async function hours(db: Db, ids: string[], n = 24, now = Date.now()) {
  return buckets(db, ids, Math.floor(now / HOUR) * HOUR - (n - 1) * HOUR, HOUR, n);
}

export type Totals = { checks: number; fails: number; ms: number | null };
export function total(list: Bucket[]): Totals {
  let checks = 0, fails = 0, sum = 0, good = 0;
  for (const b of list) {
    checks += b.checks;
    fails += b.fails;
    if (b.ms !== null) {
      sum += b.ms * (b.checks - b.fails);
      good += b.checks - b.fails;
    }
  }
  return { checks, fails, ms: good ? Math.round(sum / good) : null };
}

/** This week against the one before, across all of someone's sites. */
export async function weeks(db: Db, ids: string[], now = Date.now()) {
  const from = Math.floor(now / HOUR) * HOUR + HOUR - 14 * DAY;
  const per = await buckets(db, ids, from, DAY, 14);
  const merged = Array.from({ length: 14 }, (_, i) => ({ t: from + i * DAY, ...total([...per.values()].map((l) => l[i])) }));
  const list = await incidentsOf(db, ids, { since: from });
  const mid = from + 7 * DAY;
  return {
    last: merged.slice(0, 7),
    now: merged.slice(7),
    lastTotal: total(merged.slice(0, 7)),
    nowTotal: total(merged.slice(7)),
    lastDown: downtime(list, from, mid),
    nowDown: downtime(list, mid, now),
  };
}

export type Report = Incident & { site: string; hue: number; notes: { id: string; at: Date; body: string }[] };

export async function incidentsOf(db: Db, ids: string[], opt: { since?: number; limit?: number } = {}): Promise<Report[]> {
  if (!ids.length) return [];
  const since = opt.since === undefined ? undefined : or(isNull(incidents.resolvedAt), gte(incidents.resolvedAt, new Date(opt.since)));
  const list = await db
    .select({ incident: incidents, site: monitors.name, hue: monitors.hue })
    .from(incidents)
    .innerJoin(monitors, eq(monitors.id, incidents.monitorId))
    .where(and(inArray(incidents.monitorId, ids), since))
    .orderBy(desc(incidents.startedAt))
    .limit(opt.limit ?? 200);
  const said = list.length ? await db.select().from(notes).where(inArray(notes.incidentId, list.map((l) => l.incident.id))).orderBy(desc(notes.at)) : [];
  return list.map((l) => ({ ...l.incident, site: l.site, hue: l.hue, notes: said.filter((n) => n.incidentId === l.incident.id) }));
}

export const latest = (db: Db, id: string, n = 10) => db.select().from(checks).where(eq(checks.monitorId, id)).orderBy(desc(checks.at)).limit(n);

/** Only what the public may see: never addresses, technical causes, owners or hidden sites. */
export async function statusPage(db: Db, slug: string, now = Date.now()) {
  const [owner] = await db.select({ id: users.id, title: users.statusTitle }).from(users).where(eq(users.statusSlug, slug));
  if (!owner) return null;
  const list = await db
    .select({ id: monitors.id, name: monitors.name, hue: monitors.hue, state: monitors.state, stateSince: monitors.stateSince, lastCheckAt: monitors.lastCheckAt })
    .from(monitors)
    .where(and(eq(monitors.userId, owner.id), eq(monitors.isPublic, true), eq(monitors.paused, false)))
    .orderBy(monitors.createdAt, monitors.id);
  const ids = list.map((m) => m.id);
  const [per, events] = await Promise.all([days(db, ids, 90, now), incidentsOf(db, ids, { since: now - 14 * DAY })]);
  return { title: owner.title, sites: list.map((m) => ({ ...m, days: per.get(m.id)! })), events: events.map((e) => ({ id: e.id, site: e.site, startedAt: e.startedAt, resolvedAt: e.resolvedAt, notes: e.notes })) };
}
