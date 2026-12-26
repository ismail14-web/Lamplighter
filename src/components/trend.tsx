"use client";

import { useState } from "react";
import { roof } from "@/lib/numbers";
import { At, write, type Format } from "./when";

export type Point = { t: number; v: number | null; before?: number | null; checks: number; fails: number };

const seconds = (ms: number) => (ms >= 1000 ? `${Math.round(ms / 100) / 10} s` : `${Math.round(ms)} ms`);

/** Soft curve that never overshoots a value; gaps stay gaps. */
function curve(values: (number | null | undefined)[], top: number): { line: string; area: string } {
  const step = 100 / Math.max(1, values.length - 1);
  let line = "", area = "", start = 0, prev: [number, number] | null = null;
  const f = (n: number) => n.toFixed(2);
  const close = () => { if (prev) area += `L${f(prev[0])} 100L${f(start)} 100Z`; };
  values.forEach((v, i) => {
    if (v === null || v === undefined) { close(); prev = null; return; }
    const x = i * step, y = 100 - (v / top) * 100;
    if (!prev) { const m = `M${f(x)} ${f(y)}`; line += `${m}h0.01`; area += m; start = x; }
    else { const mid = f((prev[0] + x) / 2); const c = `C${mid} ${f(prev[1])} ${mid} ${f(y)} ${f(x)} ${f(y)}`; line += c; area += c; }
    prev = [x, y];
  });
  close();
  return { line, area };
}

export function Trend({ points, format, axis, label, now = "Now", before, height = 200 }: { points: Point[]; format: Format; axis: Format; label: string; now?: string; before?: string; height?: number }) {
  const [at, setAt] = useState<number | null>(null);
  const top = roof(Math.max(0, ...points.flatMap((p) => [p.v ?? 0, p.before ?? 0])));
  const main = curve(points.map((p) => p.v), top);
  const old = before ? curve(points.map((p) => p.before), top) : null;
  const last = points.length - 1;
  const spot = at === null ? null : points[at];
  const x = (i: number) => (i / Math.max(1, last)) * 100;
  const y = (v: number) => 100 - (v / top) * 100;
  const marks = [0, 1, 2, 3].map((k) => Math.round((k * last) / 3));

  return (
    <div>
      {before && (
        <p className="mb-3 flex gap-5 text-sm text-soft">
          <span className="flex items-center gap-2"><i className="h-0.5 w-5 rounded bg-plum" />{now}</span>
          <span className="flex items-center gap-2"><i className="w-5 border-t-2 border-dashed border-[#8d95a5]" />{before}</span>
        </p>
      )}
      <div
        className="relative ml-14 touch-pan-y rounded-lg"
        style={{ height }}
        role="group"
        aria-label={`${label}. Use the left and right arrow keys to read values.`}
        tabIndex={0}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setAt(Math.max(0, Math.min(last, Math.round(((e.clientX - box.left) / box.width) * last))));
        }}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const go = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (!go) return;
          e.preventDefault();
          setAt((i) => Math.max(0, Math.min(last, (i ?? (go > 0 ? -1 : last + 1)) + go)));
        }}
      >
        {[1, 0.5, 0].map((k) => (
          <div key={k} className="absolute inset-x-0 border-t border-line" style={{ top: `${(1 - k) * 100}%` }}>
            <span className="absolute -left-14 w-12 -translate-y-1/2 text-right whitespace-nowrap text-xs text-soft tabular-nums">{seconds(top * k)}</span>
          </div>
        ))}
        <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden fill="none">
          <path d={main.area} fill="#4b4f96" fillOpacity="0.09" />
          {old && <path d={old.line} stroke="#8d95a5" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />}
          <path d={main.line} stroke="#4b4f96" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {points.map((p, i) => p.v !== null && (points[i - 1]?.v ?? null) === null && (points[i + 1]?.v ?? null) === null && <i key={`alone${i}`} className="absolute size-2 -translate-1/2 rounded-full bg-plum" style={{ left: `${x(i)}%`, top: `${y(p.v)}%` }} />)}
        {points.map((p, i) => p.fails > 0 && <i key={i} className="absolute -bottom-px h-3 w-[3px] -translate-x-1/2 rounded-t bg-[#d2503f]" style={{ left: `${x(i)}%` }} />)}
        {spot && at !== null && (
          <>
            <i className="absolute inset-y-0 w-px bg-ink/30" style={{ left: `${x(at)}%` }} />
            {spot.v !== null && <i className="absolute size-3 -translate-1/2 rounded-full border-2 border-card bg-plum" style={{ left: `${x(at)}%`, top: `${y(spot.v)}%` }} />}
            <div role="status" className="pointer-events-none absolute -top-2 z-10 w-max rounded-2xl bg-ink px-3.5 py-2.5 text-sm text-white shadow-lg" style={{ left: `${x(at)}%`, transform: `translateX(${x(at) > 55 ? "calc(-100% - 12px)" : "12px"})` }}>
              <span className="block text-white/75">{write(spot.t, format)}</span>
              <span className="block font-medium tabular-nums">{spot.v === null ? (spot.checks ? "No answer" : "Not checked") : seconds(spot.v)}</span>
              {before && spot.before != null && <span className="block text-white/75 tabular-nums">{before}: {seconds(spot.before)}</span>}
              {spot.fails > 0 && <span className="block text-[#ffb3a5] tabular-nums">{spot.fails} of {spot.checks} checks failed</span>}
            </div>
          </>
        )}
      </div>
      <div className="relative mt-2.5 ml-14 h-5 text-xs text-soft" aria-hidden>
        {marks.map((i, k) => <span key={k} className="absolute" style={{ left: `${x(i)}%`, transform: `translateX(-${k === 3 ? 100 : k ? 50 : 0}%)` }}><At t={points[i].t} format={axis} /></span>)}
      </div>
      <details className="mt-2 text-sm text-soft">
        <summary className="w-fit underline-offset-4 hover:underline">Show as a table</summary>
        <div className="mt-2 max-h-60 overflow-auto">
          <table className="w-full text-left tabular-nums">
            <thead><tr><th className="py-1 font-medium">Time</th><th className="font-medium">{before ? now : "Answer time"}</th>{before && <th className="font-medium">{before}</th>}<th className="font-medium">Failed</th></tr></thead>
            <tbody>{points.map((p) => <tr key={p.t} className="border-t border-line"><td className="py-1"><At t={p.t} format={format} /></td><td>{p.v === null ? "–" : seconds(p.v)}</td>{before && <td>{p.before == null ? "–" : seconds(p.before)}</td>}<td>{p.checks ? `${p.fails} of ${p.checks}` : "–"}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
