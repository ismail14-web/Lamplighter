import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "../db";
import { channels, type Channel, type ChannelKind } from "../schema";
import { explain, request } from "./probe";

export type Alert = { type: "down" | "up" | "test"; site: string; url: string; cause: string | null; startedAt: Date; at: Date };

export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
  return `${Math.floor(h / 24)} days`;
}

/** Names are typed by people, so stop them from pinging a whole chat room. */
const calm = (s: string) => s.replace(/[<>@`*_~|]/g, " ").trim();

export function message(a: Alert): string {
  const site = calm(a.site);
  if (a.type === "test") return `Lamplighter can reach you here. Alerts for your sites will look like this.`;
  if (a.type === "down") return `🌑 ${site} went dark. ${calm(a.cause ?? "")}`.trim();
  return `💡 ${site} is lit again after ${duration(a.at.getTime() - a.startedAt.getTime())}.`;
}

export function payload(kind: ChannelKind, a: Alert): string {
  const text = message(a);
  if (kind === "discord") return JSON.stringify({ content: text, allowed_mentions: { parse: [] } });
  if (kind === "slack") return JSON.stringify({ text });
  return JSON.stringify({ type: a.type, site: a.site, url: a.url, cause: a.cause, startedAt: a.startedAt.toISOString(), at: a.at.toISOString(), message: text });
}

export const sign = (secret: string, body: string) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

const TIMEOUT = 8000;

/** Delivers one alert, trying up to three times. Returns the problem, if any. */
export async function deliver(c: Pick<Channel, "kind" | "url" | "secret">, a: Alert, pauses = [1000, 4000]): Promise<string | null> {
  const body = payload(c.kind, a);
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (c.kind === "webhook") headers["x-lamplighter-signature"] = sign(c.secret, body);
  let problem: string | null = null;
  for (let i = 0; i <= pauses.length; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, pauses[i - 1]));
    try {
      const r = await request(new URL(c.url), { method: "POST", readBody: false, signal: AbortSignal.timeout(TIMEOUT), headers, payload: body });
      if (r.status >= 200 && r.status < 300) return null;
      problem = `The receiver answered ${r.status}`;
      // Asking again won't help when the address itself is wrong.
      if (r.status < 500 && r.status !== 429) return problem;
    } catch (e) {
      problem = explain(e, TIMEOUT);
    }
  }
  return problem;
}

export async function alertUser(db: Db, userId: string, a: Alert) {
  const list = await db.select().from(channels).where(eq(channels.userId, userId));
  await Promise.all(
    list.map(async (c) => {
      const lastError = await deliver(c, a);
      await db.update(channels).set({ lastAt: new Date(), lastError }).where(eq(channels.id, c.id));
    }),
  );
}
