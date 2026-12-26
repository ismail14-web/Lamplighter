import { sql } from "drizzle-orm";
import { bigint, bigserial, boolean, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const time = (name: string) => timestamp(name, { withTimezone: true });

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** Demo visitors have neither an email nor a password. */
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  demo: boolean("demo").notNull().default(false),
  statusSlug: text("status_slug").notNull().unique(),
  statusTitle: text("status_title").notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  /** SHA-256 of the cookie value, so a leaked table can't be used to log in. */
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: time("expires_at").notNull(),
});

export type State = "new" | "up" | "slow" | "down";
export type PracticeMode = "ok" | "slow" | "down";

export const monitors = pgTable(
  "monitors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    url: text("url").notNull(),
    method: text("method").$type<"GET" | "HEAD">().notNull().default("GET"),
    /** "2xx" or an exact code such as "204". */
    expect: text("expect").notNull().default("2xx"),
    keyword: text("keyword"),
    intervalS: integer("interval_s").notNull().default(60),
    timeoutMs: integer("timeout_ms").notNull().default(10_000),
    slowMs: integer("slow_ms").notNull().default(1500),
    hue: integer("hue").notNull().default(0),
    isPublic: boolean("is_public").notNull().default(true),
    paused: boolean("paused").notNull().default(false),
    /** Set on built-in practice sites, which visitors can break on purpose. */
    practice: text("practice").$type<PracticeMode>(),
    state: text("state").$type<State>().notNull().default("new"),
    stateSince: time("state_since").notNull().defaultNow(),
    failStreak: integer("fail_streak").notNull().default(0),
    failingSince: time("failing_since"),
    nextCheckAt: time("next_check_at").notNull().defaultNow(),
    lastCheckAt: time("last_check_at"),
    lastMs: integer("last_ms"),
    lastError: text("last_error"),
    certExpiresAt: time("cert_expires_at"),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [index("monitors_due").on(t.nextCheckAt).where(sql`not ${t.paused}`), index("monitors_user").on(t.userId)],
);

/** Every single check, kept for a week. */
export const checks = pgTable(
  "checks",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    monitorId: uuid("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
    at: time("at").notNull().defaultNow(),
    ok: boolean("ok").notNull(),
    ms: integer("ms").notNull(),
    status: integer("status"),
    error: text("error"),
  },
  (t) => [index("checks_recent").on(t.monitorId, t.at.desc())],
);

/** Hourly totals, kept for over a year. Long charts read these. */
export const hourly = pgTable(
  "hourly",
  {
    monitorId: uuid("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
    hour: time("hour").notNull(),
    checks: integer("checks").notNull(),
    fails: integer("fails").notNull(),
    /** Response times of successful checks only. */
    sumMs: bigint("sum_ms", { mode: "number" }).notNull(),
    maxMs: integer("max_ms").notNull(),
  },
  (t) => [primaryKey({ columns: [t.monitorId, t.hour] })],
);

export const incidents = pgTable(
  "incidents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    monitorId: uuid("monitor_id").notNull().references(() => monitors.id, { onDelete: "cascade" }),
    startedAt: time("started_at").notNull(),
    resolvedAt: time("resolved_at"),
    cause: text("cause").notNull(),
  },
  (t) => [
    index("incidents_recent").on(t.monitorId, t.startedAt.desc()),
    // The database itself guarantees at most one open incident per site.
    uniqueIndex("incidents_one_open").on(t.monitorId).where(sql`${t.resolvedAt} is null`),
  ],
);

export const notes = pgTable("notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  incidentId: uuid("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  at: time("at").notNull().defaultNow(),
  body: text("body").notNull(),
});

export type ChannelKind = "discord" | "slack" | "webhook";

export const channels = pgTable("channels", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").$type<ChannelKind>().notNull(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  /** Signs generic webhooks so the receiver can trust them. */
  secret: text("secret").notNull(),
  lastAt: time("last_at"),
  lastError: text("last_error"),
  createdAt: time("created_at").notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Monitor = typeof monitors.$inferSelect;
export type Incident = typeof incidents.$inferSelect;
export type Channel = typeof channels.$inferSelect;
