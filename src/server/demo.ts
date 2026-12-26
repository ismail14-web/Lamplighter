import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Db } from "./db";
import { hourly, incidents, monitors, notes, users } from "./schema";

const MIN = 60_000;
const HOUR = 60 * MIN;

/** Fictional places. The .example ending can never belong to anyone. */
const PLACES: { name: string; host: string; base: number; outages: { hoursAgo: number; min: number; cause: string; note?: string }[] }[] = [
  { name: "Harbour Café", host: "harbour-cafe.example", base: 140, outages: [{ hoursAgo: 24 * 41, min: 18, cause: "Answered 502 instead of success" }] },
  { name: "Atlas Books", host: "atlas-books.example", base: 210, outages: [{ hoursAgo: 53, min: 26, cause: "No answer within 10 s", note: "The database ran out of connections. We raised the limit and added an alert for it." }, { hoursAgo: 24 * 23, min: 47, cause: "The server refused the connection" }] },
  { name: "Checkout API", host: "api.atlas-books.example", base: 95, outages: [{ hoursAgo: 53, min: 31, cause: "Answered 503 instead of success", note: "Same cause as Atlas Books: the shared database." }] },
  { name: "Riad Bookings", host: "riad-bookings.example", base: 320, outages: [{ hoursAgo: 24 * 9 + 5, min: 64, cause: "The security certificate has expired", note: "The certificate renewed late. Renewal now runs two weeks early." }] },
  { name: "Tide Times", host: "tide-times.example", base: 175, outages: [] },
];

export async function createDemo(db: Db, now = Date.now()) {
  const tag = randomBytes(4).toString("hex");
  return db.transaction(async (tx) => {
    const [user] = await tx.insert(users).values({ name: "Visitor", demo: true, statusSlug: `demo-${tag}`, statusTitle: "Medina Studio" }).returning();
    const made = await tx
      .insert(monitors)
      .values(PLACES.map((p, i) => ({ userId: user.id, name: p.name, url: `https://${p.host}/`, practice: "ok" as const, hue: i, intervalS: 30, state: "up" as const, stateSince: new Date(now - (p.outages[0]?.hoursAgo ?? 24 * 90) * HOUR + (p.outages[0]?.min ?? 0) * MIN), createdAt: new Date(now - 90 * 24 * HOUR + i) })))
      .returning();
    // RETURNING order isn't promised, so match by name.
    for (const p of PLACES) {
      const id = made.find((m) => m.name === p.name)!.id;
      const from = sql`${new Date(now).toISOString()}::timestamptz`;
      // Three months of hourly totals, busier in the evening, made inside the database.
      await tx.execute(sql`
        insert into hourly (monitor_id, hour, checks, fails, sum_ms, max_ms)
        select ${id}::uuid, h, 120, 0, (120 * ms)::bigint, (ms * 1.7)::int
        from (select h, ${p.base}::int * (1 + 0.22 * sin((extract(hour from h) - 14) / 24 * 2 * pi()) + 0.10 * sin(extract(epoch from h) / 400000) + 0.14 * random()) as ms
              from generate_series(date_trunc('hour', ${from}) - interval '90 days', date_trunc('hour', ${from}) - interval '1 hour', interval '1 hour') h) s`);
      await tx.execute(sql`
        insert into checks (monitor_id, at, ok, ms, status)
        select ${id}::uuid, t, true, (${p.base}::int * (1 + 0.22 * sin((extract(hour from t) - 14) / 24 * 2 * pi()) + 0.30 * random() * random()))::int, 200
        from generate_series(${from} - interval '26 hours', ${from} - interval '30 seconds', interval '3 minutes') t`);
      for (const o of p.outages) {
        const start = now - o.hoursAgo * HOUR;
        const end = start + o.min * MIN;
        const [incident] = await tx.insert(incidents).values({ monitorId: id, startedAt: new Date(start), resolvedAt: new Date(end), cause: o.cause }).returning();
        if (o.note) await tx.insert(notes).values({ incidentId: incident.id, at: new Date(end + 12 * MIN), body: o.note });
        for (let h = Math.floor(start / HOUR) * HOUR; h < end; h += HOUR) {
          const fails = Math.round(((Math.min(end, h + HOUR) - Math.max(start, h)) / HOUR) * 120);
          await tx.update(hourly).set({ fails, sumMs: sql`${hourly.sumMs} * ${120 - fails} / 120` }).where(sql`${hourly.monitorId} = ${id} and ${hourly.hour} = ${new Date(h).toISOString()}::timestamptz`);
        }
      }
    }
    return user;
  });
}
