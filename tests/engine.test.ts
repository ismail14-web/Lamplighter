import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { isPublicAddress, parseTarget } from "@/server/engine/address";
import { deliver, duration, message, payload, sign, type Alert } from "@/server/engine/notify";
import { practiceProbe } from "@/server/engine/practice";
import { probe, type Target } from "@/server/engine/probe";
import { judge, type Memory } from "@/server/engine/verdict";

describe("addresses", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "2002:7f00:1::", "nonsense"])("refuses %s", (ip) => expect(isPublicAddress(ip)).toBe(false));
  it.each(["1.1.1.1", "8.8.8.8", "172.32.0.1", "2606:4700:4700::1111"])("accepts %s", (ip) => expect(isPublicAddress(ip)).toBe(true));
  it("completes and cleans what people type", () => {
    expect(parseTarget(" example.com/a#top ")).toEqual({ url: "https://example.com/a" });
    expect(parseTarget("http://example.com")).toEqual({ url: "http://example.com/" });
  });
  // The numeric forms all mean 127.0.0.1.
  it.each(["ftp://example.com", "file:///etc/passwd", "https://me:pw@example.com", "localhost:3000", "http://2130706433", "http://0x7f.1", "http://[::1]/", "https://db.internal", "", "javascript:alert(1)"])("refuses %s", (t) => expect(parseTarget(t)).toHaveProperty("problem"));
});

describe("checking a real server", () => {
  let server: Server;
  let base: string;
  const hits: { path: string; method: string; body: string; signature?: string }[] = [];
  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (d) => (body += d));
      req.on("end", () => {
        const path = req.url!;
        hits.push({ path, method: req.method!, body, signature: req.headers["x-lamplighter-signature"] as string });
        if (path === "/slow") return void setTimeout(() => res.end("late"), 1500);
        if (path === "/loop") return void res.writeHead(302, { location: "/loop" }).end();
        if (path === "/moved") return void res.writeHead(301, { location: "/ok" }).end();
        if (path === "/broken") return void res.writeHead(503).end();
        if (path === "/flaky") return void res.writeHead(hits.filter((h) => h.path === path).length < 2 ? 500 : 204).end();
        if (path === "/drop") return void req.socket.destroy();
        res.end("Fresh bread every day");
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => server.close());
  afterEach(() => vi.unstubAllEnvs());
  const ask = (path: string, more: Partial<Target> = {}) => probe({ url: base + path, method: "GET", expect: "2xx", keyword: null, timeoutMs: 400, ...more });

  it("never reaches a private address, not even through a name", async () => {
    expect(await ask("/ok")).toMatchObject({ ok: false, error: "The address isn't on the public internet" });
    expect(await ask("", { url: base.replace("127.0.0.1", "localhost") })).toMatchObject({ ok: false, error: "The address isn't on the public internet" });
    expect(hits).toHaveLength(0);
  });
  it("understands good and bad answers", async () => {
    vi.stubEnv("ALLOW_PRIVATE_TARGETS", "1");
    expect(await ask("/ok")).toMatchObject({ ok: true, status: 200, error: null });
    expect(await ask("/moved")).toMatchObject({ ok: true, status: 200 });
    expect(await ask("/moved", { expect: "301" })).toMatchObject({ ok: true, status: 301 });
    expect(await ask("/broken")).toMatchObject({ ok: false, error: "Answered 503 instead of success" });
    expect(await ask("/loop")).toMatchObject({ ok: false, error: "It redirects too many times" });
    expect(await ask("/slow")).toMatchObject({ ok: false, error: "No answer within 0.4 s" });
    expect(await ask("/drop")).toMatchObject({ ok: false, error: "The server dropped the connection" });
    expect(await ask("/ok", { keyword: "bread" })).toMatchObject({ ok: true });
    expect(await ask("/ok", { keyword: "cake" })).toMatchObject({ ok: false, error: "The page no longer contains “cake”" });
  });
  it("signs webhooks and retries only when it could help", async () => {
    vi.stubEnv("ALLOW_PRIVATE_TARGETS", "1");
    const at = new Date();
    const a: Alert = { type: "down", site: "Shop", url: "https://shop.example", cause: "Boom", startedAt: at, at };
    expect(await deliver({ kind: "webhook", url: `${base}/flaky`, secret: "s3" }, a, [1, 1])).toBeNull();
    const got = hits.filter((h) => h.path === "/flaky");
    expect(got).toHaveLength(2);
    expect(got[1].signature).toBe(sign("s3", got[1].body));
    expect(JSON.parse(got[1].body)).toMatchObject({ type: "down", site: "Shop", cause: "Boom" });
    expect(await deliver({ kind: "webhook", url: `${base}/broken`, secret: "s" }, a, [1])).toBe("The receiver answered 503");
  });
});

describe("deciding", () => {
  const t = (s: number) => new Date(1_700_000_000_000 + s * 1000);
  const fresh: Memory = { state: "up", stateSince: t(0), failStreak: 0, failingSince: null };
  const bad = { ok: false, ms: 10 };

  it("forgives one hiccup", () => {
    const a = judge(fresh, bad, 1000, t(10));
    expect(a).toMatchObject({ state: "up", event: null, recheck: true, failStreak: 1 });
    expect(judge(a, { ok: true, ms: 10 }, 1000, t(15))).toMatchObject({ state: "up", event: null, failStreak: 0, failingSince: null, stateSince: t(0) });
  });
  it("raises the alarm once, dated from the first failure", () => {
    const b = judge(judge(fresh, bad, 1000, t(10)), bad, 1000, t(15));
    expect(b).toMatchObject({ state: "down", event: "down", stateSince: t(10) });
    expect(judge(b, bad, 1000, t(75))).toMatchObject({ state: "down", event: null, stateSince: t(10) });
    expect(judge(b, { ok: true, ms: 10 }, 1000, t(75))).toMatchObject({ state: "up", event: "up", stateSince: t(75) });
  });
  it("tells slow from up without an alarm", () => {
    expect(judge(fresh, { ok: true, ms: 1001 }, 1000, t(5))).toMatchObject({ state: "slow", event: null, stateSince: t(5) });
    expect(judge(fresh, { ok: true, ms: 1000 }, 1000, t(5))).toMatchObject({ state: "up" });
  });
});

describe("messages", () => {
  const at = new Date();
  const a: Alert = { type: "up", site: "<!everyone> @here Shop", url: "https://shop.example", cause: null, startedAt: new Date(at.getTime() - 26 * 60_000), at };
  it("reads well and can't ping a whole room", () => {
    expect(message(a)).toContain("is lit again after 26 min");
    expect(message(a)).not.toMatch(/[<>@]/);
    expect(JSON.parse(payload("discord", a))).toMatchObject({ allowed_mentions: { parse: [] } });
  });
  it("writes durations", () => expect([5_000, 60_000, 5_400_000, 86_400_000 * 3].map(duration)).toEqual(["5 s", "1 min", "1 h 30 min", "3 days"]));
  it("practice sites obey their switch", () => {
    const id = "abcdef00-0000-0000-0000-000000000000";
    expect(practiceProbe(id, "down").ok).toBe(false);
    expect(practiceProbe(id, "ok").ms).toBeLessThan(700);
    expect(practiceProbe(id, "slow").ms).toBeGreaterThan(1900);
  });
});
