import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const derive = (pw: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(pw.normalize("NFKC"), salt, 32, COST, (e, k) => (e ? no(e) : ok(k))));

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await derive(pw, salt)).toString("base64url")}`;
}

/** With no stored hash it still does the work, so timing doesn't reveal which emails exist. */
export async function verifyPassword(pw: string, stored: string | null | undefined) {
  const [salt, key] = (stored ?? `${"A".repeat(22)}.${"A".repeat(43)}`).split(".");
  const same = timingSafeEqual(await derive(pw, Buffer.from(salt, "base64url")), Buffer.from(key, "base64url"));
  return same && !!stored;
}
