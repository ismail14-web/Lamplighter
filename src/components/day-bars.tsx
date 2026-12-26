"use client";

import { useState } from "react";
import { percent, uptime } from "@/lib/numbers";
import { write } from "./when";

type Day = { t: number; checks: number; fails: number };

/** One bar per day. The coral part shows how much of that day failed. */
export function DayBars({ days, name }: { days: Day[]; name: string }) {
  const [at, setAt] = useState<number | null>(null);
  const spot = at === null ? null : days[at];
  const bad = days.filter((d) => d.fails).length;
  return (
    <div className="relative" onPointerLeave={() => setAt(null)}>
      <div
        className="flex h-10 items-end gap-[2px]"
        role="img"
        aria-label={`${name}, last ${days.length} days: ${bad ? `trouble on ${bad} ${bad === 1 ? "day" : "days"}` : "no trouble"}`}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setAt(Math.max(0, Math.min(days.length - 1, Math.floor(((e.clientX - box.left) / box.width) * days.length))));
        }}
      >
        {days.map((d, i) => (
          <i key={d.t} className={`relative h-full flex-1 overflow-hidden rounded-[2px] transition-opacity ${d.checks ? "bg-[#7fb8a6]" : "bg-line"} ${at !== null && at !== i ? "opacity-55" : ""} ${i < days.length - 45 ? "max-sm:hidden" : ""}`}>
            {d.fails > 0 && <i className="absolute inset-x-0 bottom-0 bg-[#d2503f]" style={{ height: `${Math.max(22, Math.min(100, (300 * d.fails) / d.checks))}%` }} />}
          </i>
        ))}
      </div>
      {spot && at !== null && (
        <div className="pointer-events-none absolute bottom-full z-10 mb-2 w-max -translate-x-1/2 rounded-2xl bg-ink px-3.5 py-2 text-sm text-white shadow-lg max-sm:hidden" style={{ left: `clamp(4.500rem, ${((at + 0.5) / days.length) * 100}%, calc(100% - 4.500rem))` }}>
          <span className="block text-white/75">{write(spot.t, "day", "UTC")}</span>
          <span className="block font-medium tabular-nums">{spot.checks ? `${percent(uptime(spot.checks, spot.fails))} up` : "Not checked yet"}</span>
        </div>
      )}
    </div>
  );
}
