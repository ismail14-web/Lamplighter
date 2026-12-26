/** Small in-memory rate limiter for sign-ins and demos. */
const seen = new Map<string, { n: number; until: number }>();

export function allow(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  if (seen.size > 10_000) for (const [k, v] of seen) if (v.until < now) seen.delete(k);
  const e = seen.get(key);
  if (!e || e.until < now) {
    seen.set(key, { n: 1, until: now + windowMs });
    return true;
  }
  e.n++;
  return e.n <= max;
}
