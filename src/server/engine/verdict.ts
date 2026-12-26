import type { State } from "../schema";

/** A single failure is often a hiccup, so it takes two in a row to raise the alarm. */
export const FAILURES_TO_ALARM = 2;
/** After a first failure, look again quickly instead of waiting for the next round. */
export const RECHECK_S = 5;

export type Memory = { state: State; stateSince: Date; failStreak: number; failingSince: Date | null };
export type Verdict = Memory & { event: "down" | "up" | null; recheck: boolean };

/** Pure decision: given what we knew and what we just saw, what is true now? */
export function judge(was: Memory, seen: { ok: boolean; ms: number }, slowMs: number, at: Date): Verdict {
  if (seen.ok) {
    const state: State = seen.ms > slowMs ? "slow" : "up";
    return { state, stateSince: state === was.state ? was.stateSince : at, failStreak: 0, failingSince: null, event: was.state === "down" ? "up" : null, recheck: false };
  }
  const failStreak = was.failStreak + 1;
  const failingSince = was.failingSince ?? at;
  if (was.state === "down") return { ...was, failStreak, failingSince, event: null, recheck: false };
  if (failStreak >= FAILURES_TO_ALARM) return { state: "down", stateSince: failingSince, failStreak, failingSince, event: "down", recheck: false };
  return { ...was, failStreak, failingSince, event: null, recheck: true };
}
