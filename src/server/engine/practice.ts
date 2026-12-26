import type { PracticeMode } from "../schema";
import type { Result } from "./probe";

/** A pretend site for demos, with a believable pulse of its own. */
export function practiceProbe(id: string, mode: PracticeMode, now = Date.now(), random = Math.random): Result {
  const seed = parseInt(id.replace(/-/g, "").slice(0, 6), 16);
  if (mode === "down") return { ok: false, ms: 40, status: 503, error: "Answered 503 instead of success", certExpiresAt: null };
  const ms = Math.round((90 + (seed % 260)) * (1 + 0.18 * Math.sin(now / 9e5 + seed) + 0.25 * random() ** 3) + (mode === "slow" ? 1900 + 500 * random() : 0));
  return { ok: true, ms, status: 200, error: null, certExpiresAt: null };
}
