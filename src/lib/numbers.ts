/** Uptime in percent, or null when nothing was measured. */
export const uptime = (checks: number, fails: number) => (checks > 0 ? (100 * (checks - fails)) / checks : null);

/** Rounds down, so a site that failed even once never reads "100%". */
export function percent(v: number | null, digits = 2): string {
  if (v === null) return "–";
  if (v >= 100) return "100%";
  const k = 10 ** digits;
  return `${(Math.floor(v * k) / k).toFixed(digits)}%`;
}

export function ago(from: Date | string | number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(from).getTime()) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 48 * 3600) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} days ago`;
}

export function span(ms: number): string {
  const m = Math.floor(ms / 60_000);
  if (m < 1) return `${Math.max(1, Math.round(ms / 1000))} s`;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
  return `${Math.floor(h / 24)} days`;
}

/** How long incidents overlapped a window, in milliseconds. */
export function downtime(list: { startedAt: Date; resolvedAt: Date | null }[], from: number, to: number): number {
  return list.reduce((sum, i) => sum + Math.max(0, Math.min(i.resolvedAt?.getTime() ?? to, to) - Math.max(i.startedAt.getTime(), from)), 0);
}

export const clock = () => Date.now();

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const word = (n: number) => WORDS[n] ?? String(n);

/** The next round number up, for the top of a chart. */
export function roof(v: number): number {
  if (v <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 4, 5, 10].find((k) => k * p >= v) ?? 10) * p;
}

/** One plain sentence about how everything is doing. */
export function headline(sites: { name: string; state: string; paused: boolean }[]): string {
  const on = sites.filter((s) => !s.paused);
  const down = on.filter((s) => s.state === "down");
  const slow = on.filter((s) => s.state === "slow");
  if (!sites.length) return "Your street is waiting for its first lamp.";
  if (!on.length) return "Every lamp is paused.";
  if (down.length === 1) return `${down[0].name} has gone dark.`;
  if (down.length) return `${word(down.length)[0].toUpperCase()}${word(down.length).slice(1)} lamps have gone dark.`;
  if (slow.length === 1) return `All lit, but ${slow[0].name} is slow.`;
  if (slow.length) return `All lit, but ${word(slow.length)} are slow.`;
  if (on.length === 2) return "Both lamps are lit.";
  return on.length === 1 ? "Your lamp is lit." : `All ${word(on.length)} lamps are lit.`;
}
