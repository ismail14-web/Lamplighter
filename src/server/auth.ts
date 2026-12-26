import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "./db";
import { sessions, users, type User } from "./schema";

const COOKIE = "lamplighter";
const DAYS = 30;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export async function signIn(user: Pick<User, "id" | "demo">) {
  const token = randomBytes(32).toString("base64url");
  const maxAge = (user.demo ? 1 : DAYS) * 86_400;
  await (await getDb()).insert(sessions).values({ id: digest(token), userId: user.id, expiresAt: new Date(Date.now() + maxAge * 1000) });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1", path: "/", maxAge });
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await (await getDb()).delete(sessions).where(eq(sessions.id, digest(token)));
  jar.delete(COOKIE);
}

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await (await getDb())
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, digest(token)), gt(sessions.expiresAt, new Date())));
  return row?.user ?? null;
});

export async function requireUser(): Promise<User> {
  return (await currentUser()) ?? redirect("/login");
}
