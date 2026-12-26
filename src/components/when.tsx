"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ago, span } from "@/lib/numbers";

const FORMATS = {
  hour: { hour: "2-digit", minute: "2-digit" },
  weekday: { weekday: "short" },
  day: { day: "numeric", month: "short" },
  full: { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;
export type Format = keyof typeof FORMATS;

export const write = (t: number, f: Format, timeZone?: string) => new Intl.DateTimeFormat("en-GB", { ...FORMATS[f], timeZone }).format(t);

const never = () => () => {};
/** False on the server and during hydration, true afterwards. */
export const useMounted = () => useSyncExternalStore(never, () => true, () => false);

/** A moment in the reader's own time zone. */
export function At({ t, format = "full" }: { t: number; format?: Format }) {
  const mounted = useMounted();
  return <time dateTime={new Date(t).toISOString()}>{write(t, format, mounted ? undefined : "UTC")}</time>;
}

function useTick(ms: number) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}

/** "3 min ago", kept current. */
export function Ago({ t }: { t: number }) {
  useTick(5000);
  return <time dateTime={new Date(t).toISOString()} suppressHydrationWarning>{ago(t)}</time>;
}

/** How long something has lasted so far, kept current. */
export function Since({ t }: { t: number }) {
  useTick(1000);
  return <span suppressHydrationWarning className="tabular-nums">{span(Math.max(0, new Date().getTime() - t))}</span>;
}
