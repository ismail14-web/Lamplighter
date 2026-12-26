"use server";

import { randomBytes } from "node:crypto";
import { and, count, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser, signIn, signOut } from "./auth";
import { getDb } from "./db";
import { createDemo } from "./demo";
import { parseTarget } from "./engine/address";
import { deliver } from "./engine/notify";
import { visit } from "./engine/scheduler";
import { allow } from "./limit";
import { publish } from "./live";
import { hashPassword, verifyPassword } from "./password";
import { siteOf } from "./queries";
import { channels, incidents, monitors, notes, users, type PracticeMode } from "./schema";

/** What a form gets back: a message, and what was typed so nothing is lost. */
export type Reply = { error?: string; done?: string; values?: Record<string, string> };

const typed = (f: FormData): Record<string, string> => Object.fromEntries([...f].filter((e): e is [string, string] => typeof e[1] === "string" && !e[0].startsWith("$") && e[0] !== "password"));
const issue = (e: z.ZodError) => e.issues[0]?.message ?? "Please check what you typed.";
// The last address is the one our own proxy saw; earlier ones can be made up.
const visitor = async () => (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
const MINUTE = 60_000;

const Email = z.string().trim().toLowerCase().email("That email address doesn't look right.").max(200);
const Password = z.string().min(10, "Use at least 10 characters for the password.").max(200);
const Name = (what: string) => z.string().trim().min(1, `Give ${what} a name.`).max(60, "Keep the name under 60 characters.");

export async function register(_: Reply, form: FormData): Promise<Reply> {
  const values = typed(form);
  const p = z.object({ name: Name("yourself"), email: Email, password: Password }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: issue(p.error), values };
  if (!allow(`register:${await visitor()}`, 10, 60 * MINUTE)) return { error: "Too many new accounts from here. Try again in an hour.", values };
  const slug = `${p.data.name.toLowerCase().normalize("NFKD").replace(/[^a-z\d]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24) || "status"}-${randomBytes(2).toString("hex")}`;
  const [user] = await (await getDb())
    .insert(users)
    .values({ name: p.data.name, email: p.data.email, passwordHash: await hashPassword(p.data.password), statusSlug: slug, statusTitle: `${p.data.name} status` })
    .onConflictDoNothing({ target: users.email })
    .returning();
  if (!user) return { error: "There's already an account with that email. Log in instead.", values };
  await signIn(user);
  redirect("/overview");
}

export async function logIn(_: Reply, form: FormData): Promise<Reply> {
  const values = typed(form);
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const wait = { error: "Too many tries. Wait a few minutes and try again.", values };
  if (!allow(`login:${await visitor()}`, 20, 10 * MINUTE) || !allow(`login:${email}`, 8, 10 * MINUTE)) return wait;
  const [user] = await (await getDb()).select().from(users).where(eq(users.email, email));
  if (!(await verifyPassword(String(form.get("password") ?? ""), user?.passwordHash))) return { error: "That email and password don't match.", values };
  await signIn(user);
  redirect("/overview");
}

export async function logOut() {
  await signOut();
  redirect("/");
}

export async function startDemo() {
  if (!allow(`demo:${await visitor()}`, 12, 60 * MINUTE)) redirect("/login?busy=1");
  await signIn(await createDemo(await getDb()));
  redirect("/overview");
}

const Site = z.object({
  name: Name("the site"),
  url: z.string().min(1, "Add the address to check.").max(500),
  method: z.enum(["GET", "HEAD"]).default("GET"),
  expect: z.string().trim().regex(/^(2xx|[1-5]\d\d)$/, "The expected answer is a code such as 200, or 2xx for any success."),
  keyword: z.string().trim().max(200).transform((s) => s || null),
  intervalS: z.coerce.number().refine((n) => [30, 60, 300, 900, 3600].includes(n), "Choose how often to check."),
  timeoutMs: z.coerce.number().int().min(1000, "Wait at least 1 second.").max(30_000, "Wait 30 seconds at most."),
  slowMs: z.coerce.number().int().min(50, "Slow starts at 50 ms or more.").max(30_000, "Slow can be 30,000 ms at most."),
  hue: z.coerce.number().int().min(0).max(5),
  isPublic: z.string().optional().transform((v) => v === "on"),
});

export async function saveSite(id: string | null, _: Reply, form: FormData): Promise<Reply> {
  const user = await requireUser();
  const values = typed(form);
  const p = Site.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: issue(p.error), values };
  const db = await getDb();
  const old = id ? await siteOf(db, user.id, id) : null;
  if (id && !old) return { error: "That site no longer exists.", values };
  const target = old?.practice ? { url: old.url } : parseTarget(p.data.url);
  if ("problem" in target) return { error: target.problem, values };
  if (user.demo && !old?.practice && p.data.intervalS < 60) return { error: "In the demo, your own sites are checked every minute at most.", values };
  const data = { ...p.data, url: target.url };
  if (old) {
    await db.update(monitors).set({ ...data, nextCheckAt: new Date() }).where(eq(monitors.id, old.id));
    revalidatePath("/", "layout");
    redirect(`/sites/${old.id}`);
  }
  const [{ n }] = await db.select({ n: count() }).from(monitors).where(eq(monitors.userId, user.id));
  const max = user.demo ? 8 : 25;
  if (n >= max) return { error: `You can watch ${max} sites at most.`, values };
  const [made] = await db.insert(monitors).values({ ...data, userId: user.id }).returning();
  redirect(`/sites/${made.id}`);
}

async function mine(id: string) {
  const user = await requireUser();
  const db = await getDb();
  return { user, db, site: await siteOf(db, user.id, id) };
}

export async function removeSite(id: string) {
  const { db, site } = await mine(id);
  if (site) await db.delete(monitors).where(eq(monitors.id, site.id));
  redirect("/overview");
}

export async function pauseSite(id: string, paused: boolean) {
  const { db, site } = await mine(id);
  if (!site) return;
  // An outage nobody is watching can't be timed, so pausing closes it.
  if (paused && site.state === "down") await db.update(incidents).set({ resolvedAt: new Date() }).where(and(eq(incidents.monitorId, id), isNull(incidents.resolvedAt)));
  await db.update(monitors).set(paused ? { paused, state: "new", stateSince: new Date(), failStreak: 0, failingSince: null } : { paused, nextCheckAt: new Date() }).where(eq(monitors.id, id));
  await publish(site.userId, { type: "change", monitorId: id });
  revalidatePath("/", "layout");
}

export async function checkNow(id: string) {
  const { site } = await mine(id);
  if (!site || site.paused || !allow(`check:${id}`, 6, MINUTE)) return;
  await visit(site);
  revalidatePath("/", "layout");
}

/** Breaks or fixes a practice site, then looks at it straight away. */
export async function setPractice(id: string, mode: PracticeMode) {
  const { db, site } = await mine(id);
  if (!site?.practice || !["ok", "slow", "down"].includes(mode) || !allow(`practice:${id}`, 30, MINUTE)) return;
  const [m] = await db.update(monitors).set({ practice: mode, paused: false }).where(eq(monitors.id, id)).returning();
  await visit(m);
  revalidatePath("/", "layout");
}

export async function addChannel(_: Reply, form: FormData): Promise<Reply> {
  const user = await requireUser();
  const values = typed(form);
  if (user.demo) return { error: "Alerts can't be sent from the demo. Create an account to connect one.", values };
  const p = z.object({ kind: z.enum(["discord", "slack", "webhook"]), name: Name("it"), url: z.string().min(1, "Paste the webhook address.").max(500) }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: issue(p.error), values };
  const target = parseTarget(p.data.url);
  if ("problem" in target) return { error: target.problem, values };
  const host = new URL(target.url).hostname;
  if (p.data.kind === "discord" && !/(^|\.)discord(app)?\.com$/.test(host)) return { error: "A Discord webhook starts with https://discord.com/api/webhooks/", values };
  if (p.data.kind === "slack" && host !== "hooks.slack.com") return { error: "A Slack webhook starts with https://hooks.slack.com/services/", values };
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(channels).where(eq(channels.userId, user.id));
  if (n >= 10) return { error: "You can connect 10 places at most.", values };
  await db.insert(channels).values({ ...p.data, url: target.url, userId: user.id, secret: randomBytes(24).toString("base64url") });
  revalidatePath("/alerts");
  return { done: "Connected. Send a test to make sure it arrives." };
}

export async function removeChannel(id: string) {
  const user = await requireUser();
  await (await getDb()).delete(channels).where(and(eq(channels.id, id), eq(channels.userId, user.id)));
  revalidatePath("/alerts");
}

export async function testChannel(id: string) {
  const user = await requireUser();
  const db = await getDb();
  const [c] = await db.select().from(channels).where(and(eq(channels.id, id), eq(channels.userId, user.id)));
  if (!c || !allow(`test:${user.id}`, 10, 10 * MINUTE)) return;
  const at = new Date();
  const lastError = await deliver(c, { type: "test", site: "Lamplighter", url: process.env.APP_URL ?? "", cause: null, startedAt: at, at }, []);
  await db.update(channels).set({ lastAt: at, lastError }).where(eq(channels.id, id));
  revalidatePath("/alerts");
}

export async function saveStatusPage(_: Reply, form: FormData): Promise<Reply> {
  const user = await requireUser();
  const values = typed(form);
  const p = z
    .object({ statusTitle: Name("the page"), statusSlug: z.string().trim().toLowerCase().regex(/^[a-z\d](?:[a-z\d-]{1,38}[a-z\d])$/, "The link can use 3 to 40 letters, numbers and dashes.") })
    .safeParse(Object.fromEntries(form));
  if (!p.success) return { error: issue(p.error), values };
  const db = await getDb();
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.statusSlug, p.data.statusSlug));
  if (taken && taken.id !== user.id) return { error: "Someone already uses that link. Try another.", values };
  await db.update(users).set(p.data).where(eq(users.id, user.id));
  revalidatePath("/", "layout");
  return { done: "Saved." };
}

export async function setPublic(id: string, isPublic: boolean) {
  const { db, site } = await mine(id);
  if (site) await db.update(monitors).set({ isPublic }).where(eq(monitors.id, id));
  revalidatePath("/status-page");
}

export async function addNote(incidentId: string, _: Reply, form: FormData): Promise<Reply> {
  const user = await requireUser();
  const body = String(form.get("body") ?? "").trim();
  if (!body) return { error: "Write something first." };
  if (body.length > 1000) return { error: "Keep updates under 1,000 characters.", values: { body } };
  const db = await getDb();
  const [own] = await db.select({ id: incidents.id }).from(incidents).innerJoin(monitors, eq(monitors.id, incidents.monitorId)).where(and(eq(incidents.id, incidentId), eq(monitors.userId, user.id)));
  if (!own) return { error: "That incident no longer exists." };
  await db.insert(notes).values({ incidentId, body });
  revalidatePath("/", "layout");
  return { done: "Posted." };
}
