import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { SQL } from "drizzle-orm";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import type { Sql } from "postgres";
import * as schema from "./schema";

export type Db = PgliteDatabase<typeof schema>;
type Handle = { db: Db; pg: Sql | null };

// Next.js can load this module more than once; the connection must stay single.
const store = globalThis as unknown as { __lampDb?: Promise<Handle> };

/** Opens real PostgreSQL when given an address, otherwise an embedded one. */
export async function open(address: string | undefined, folder = ".data/db"): Promise<Handle> {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  if (address) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const pg = postgres(address, { max: Number(process.env.DATABASE_POOL) || 10, onnotice: () => {} });
    const db = drizzle(pg, { schema });
    // Copies that start together take turns, so only the first one creates tables.
    const turn = postgres(address, { max: 1, onnotice: () => {} });
    try {
      await turn`select pg_advisory_lock(5261)`;
      await migrate(drizzle(turn), { migrationsFolder });
    } finally {
      await turn.end();
    }
    // Both drivers share the same query builder; only the raw result differs (see `rows`).
    return { db: db as unknown as Db, pg };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  if (folder !== "memory://") mkdirSync(path.dirname(folder), { recursive: true });
  const db = drizzle(await PGlite.create(folder), { schema });
  await migrate(db, { migrationsFolder });
  return { db, pg: null };
}

export function connection(): Promise<Handle> {
  store.__lampDb ??= open(process.env.DATABASE_URL).catch((e) => {
    store.__lampDb = undefined;
    throw e;
  });
  return store.__lampDb;
}

export const getDb = async () => (await connection()).db;

/** Runs raw SQL and returns plain rows with either driver. */
export async function rows<T>(db: Pick<Db, "execute">, query: SQL): Promise<T[]> {
  const r = (await db.execute(query)) as unknown as T[] | { rows: T[] };
  return Array.isArray(r) ? r : r.rows;
}
