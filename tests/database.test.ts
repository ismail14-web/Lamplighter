import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { downtime, headline, percent, roof, uptime } from "@/lib/numbers";
import { open, type Db } from "@/server/db";
import { createDemo } from "@/server/demo";
import type { Result } from "@/server/engine/probe";
import { claimDue, record } from "@/server/engine/run";
import { allow } from "@/server/limit";
import { hashPassword, verifyPassword } from "@/server/password";
import { days, incidentsOf, series, siteOf, sitesOf, statusPage, total, weeks } from "@/server/queries";
import { checks, hourly, incidents, monitors, users, type Monitor } from "@/server/schema";

let db: Db;
// Runs against real PostgreSQL when TEST_DATABASE_URL is set, as in CI.
beforeAll(async () => void ({ db } = await open(process.env.TEST_DATABASE_URL, "memory://")));
beforeEach(async () => void (await db.delete(users)));

const good: Result = { ok: true, ms: 120, status: 200, error: null, certExpiresAt: null };
const bad: Result = { ok: false, ms: 9, status: 503, error: "Answered 503 instead of success", certExpiresAt: null };
const T = Date.UTC(2026, 5, 10, 12, 30);
const at = (s: number) => new Date(T + s * 1000);

async function person(tag = "a") {
  const [u] = await db.insert(users).values({ name: tag, statusSlug: tag, statusTitle: `${tag} status` }).returning();
  return u;
}
async function site(userId: string, more: Partial<Monitor> = {}) {
  const [m] = await db.insert(monitors).values({ userId, name: "Shop", url: "https://shop.example/", nextCheckAt: at(0), ...more }).returning();
  return m;
}

describe("the round", () => {
  it("hands each due site to one worker only, and books the next visit", async () => {
    const u = await person();
    for (let i = 0; i < 6; i++) await site(u.id, { name: `s${i}` });
    await site(u.id, { name: "paused", paused: true });
    await site(u.id, { name: "later", nextCheckAt: at(30) });
    const all = (await Promise.all([claimDue(db, 4, at(1)), claimDue(db, 4, at(1)), claimDue(db, 4, at(1))])).flat();
    expect(all.map((m) => m.name).sort()).toEqual(["s0", "s1", "s2", "s3", "s4", "s5"]);
    expect(all[0].nextCheckAt).toEqual(at(61));
    expect(await claimDue(db, 0)).toEqual([]);
  });
});

describe("recording", () => {
  it("opens one incident, closes it, and says so once each", async () => {
    const m = await site((await person()).id);
    const steps = [good, bad, bad, bad, good, good];
    const out = [];
    for (const [i, r] of steps.entries()) out.push(await record(db, m.id, r, at(i * 60)));
    expect(out.map((o) => o!.alert?.type ?? null)).toEqual([null, null, "down", null, "up", null]);
    expect(out[1]!.monitor.nextCheckAt).toEqual(at(65));
    const list = await db.select().from(incidents);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ startedAt: at(60), resolvedAt: at(240), cause: bad.error });
  });
  it("keeps hourly totals that match the checks", async () => {
    const m = await site((await person()).id);
    for (const [i, r] of [good, { ...good, ms: 300 }, bad].entries()) await record(db, m.id, r, at(i));
    expect(await db.select().from(hourly)).toMatchObject([{ checks: 3, fails: 1, sumMs: 420, maxMs: 300 }]);
    expect(await db.select().from(checks)).toHaveLength(3);
    const s = await series(db, m.id, "24h", T + 5000);
    expect(s).toHaveLength(96);
    expect(s.at(-1)).toMatchObject({ checks: 3, fails: 1, ms: 210 });
    expect((await series(db, m.id, "7d", T + 5000)).at(-1)).toMatchObject({ checks: 3, fails: 1, ms: 210 });
  });
  it("ignores results for paused or deleted sites", async () => {
    const m = await site((await person()).id, { paused: true });
    expect(await record(db, m.id, bad, at(0))).toBeNull();
    await db.delete(monitors).where(eq(monitors.id, m.id));
    expect(await record(db, m.id, bad, at(0))).toBeNull();
    expect(await db.select().from(checks)).toHaveLength(0);
  });
});

// With several copies of the app running, events travel through PostgreSQL itself.
describe.skipIf(!process.env.TEST_DATABASE_URL)("several copies on PostgreSQL", () => {
  it("can start together on an empty database", async () => {
    const { default: postgres } = await import("postgres");
    const main = postgres(process.env.TEST_DATABASE_URL!, { max: 1 });
    const name = `fresh_${Date.now()}`;
    await main.unsafe(`create database ${name}`);
    const url = new URL(process.env.TEST_DATABASE_URL!);
    url.pathname = `/${name}`;
    const copies = await Promise.allSettled([1, 2, 3, 4].map(() => open(url.href)));
    await Promise.all(copies.map((c) => c.status === "fulfilled" && c.value.pg?.end()));
    await main.unsafe(`drop database ${name} with (force)`);
    await main.end();
    expect(copies.map((c) => c.status)).toEqual(Array(4).fill("fulfilled"));
  });
  it("send events only to the right person", async () => {
    vi.stubEnv("DATABASE_URL", process.env.TEST_DATABASE_URL);
    const { publish, subscribe } = await import("@/server/live");
    const heard: string[] = [];
    const leave = await subscribe("me", (e) => heard.push(e.type));
    await publish("someone-else", { type: "check", monitorId: "1" });
    await publish("me", { type: "change", monitorId: "1" });
    await vi.waitFor(() => expect(heard).toEqual(["change"]), 5000);
    leave();
  });
});

describe("privacy", () => {
  it("keeps people out of each other's sites", async () => {
    const [a, b] = [await person("a"), await person("b")];
    const m = await site(a.id);
    expect(await siteOf(db, b.id, m.id)).toBeNull();
    expect(await siteOf(db, a.id, "' or 1=1")).toBeNull();
    expect(await sitesOf(db, b.id)).toEqual([]);
  });
  it("shows the public only what was made public", async () => {
    const u = await person("cafe");
    await site(u.id, { name: "Open" });
    const hidden = await site(u.id, { name: "Secret", isPublic: false });
    await record(db, hidden.id, bad, new Date());
    await record(db, hidden.id, bad, new Date());
    const page = (await statusPage(db, "cafe"))!;
    expect(page.sites.map((s) => s.name)).toEqual(["Open"]);
    expect(page.events).toEqual([]);
    expect(JSON.stringify(page)).not.toMatch(/shop\.example|Secret/);
    expect(await statusPage(db, "nobody")).toBeNull();
  });
  it("tells the public about an outage without the technical cause", async () => {
    const u = await person("inn");
    const m = await site(u.id, { keyword: "hush" });
    const lost: Result = { ...bad, error: "The page no longer contains “hush”" };
    await record(db, m.id, lost, new Date());
    await record(db, m.id, lost, new Date());
    const page = (await statusPage(db, "inn"))!;
    expect(page.events).toHaveLength(1);
    expect(JSON.stringify(page)).not.toContain("hush");
  });
});

describe("the demo", () => {
  it("comes with three believable months", async () => {
    const u = await createDemo(db);
    const list = await sitesOf(db, u.id);
    const ids = list.map((s) => s.id);
    expect(list.map((s) => s.name)).toEqual(["Harbour Café", "Atlas Books", "Checkout API", "Riad Bookings", "Tide Times"]);
    expect(list.every((s) => s.recent.length === 48 && s.practice === "ok")).toBe(true);
    const books = list[1].id;
    const bars = (await days(db, ids)).get(books)!;
    expect(bars).toHaveLength(90);
    const sum = total(bars);
    // 26 + 47 minutes, at two checks a minute.
    expect(Math.abs(sum.fails - 146)).toBeLessThanOrEqual(2);
    expect(uptime(sum.checks, sum.fails)).toBeGreaterThan(99.9);
    expect(await incidentsOf(db, [books])).toHaveLength(2);
    const w = await weeks(db, ids);
    expect(w.now).toHaveLength(7);
    expect(w.nowTotal.ms).toBeGreaterThan(80);
    expect(Math.round(w.nowDown / 60_000)).toBe(57);
    expect(Math.round(w.lastDown / 60_000)).toBe(64);
  });
});

describe("small things", () => {
  it("never rounds an outage away", () => {
    expect([percent(100), percent(99.9999), percent(99.5, 1), percent(null)]).toEqual(["100%", "99.99%", "99.5%", "–"]);
  });
  it("counts only the part of an outage inside the window", () => {
    const d = (n: number) => new Date(n);
    expect(downtime([{ startedAt: d(0), resolvedAt: d(50) }, { startedAt: d(90), resolvedAt: null }, { startedAt: d(300), resolvedAt: d(400) }], 20, 100)).toBe(40);
  });
  it("sums up the street in a sentence", () => {
    const s = (name: string, state: string, paused = false) => ({ name, state, paused });
    expect(headline([])).toMatch(/first lamp/);
    expect(headline([s("A", "up"), s("B", "up"), s("C", "down", true)])).toBe("Both lamps are lit.");
    expect(headline([s("A", "down"), s("B", "slow")])).toBe("A has gone dark.");
    expect(headline([s("A", "up"), s("B", "slow")])).toBe("All lit, but B is slow.");
  });
  it("picks round chart tops", () => expect([0, 87, 230, 400, 1900].map(roof)).toEqual([100, 100, 400, 400, 2000]));
  it("checks passwords", async () => {
    const h = await hashPassword("correct horse battery");
    expect(await verifyPassword("correct horse battery", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
    expect(await verifyPassword("anything", undefined)).toBe(false);
  });
  it("limits by window", () => {
    expect([1, 2, 3].map(() => allow("k", 2, 1000, 5000))).toEqual([true, true, false]);
    expect(allow("k", 2, 1000, 6001)).toBe(true);
  });
});
