"use client";

import { useOptimistic, useTransition } from "react";
import { setPractice } from "@/server/actions";

const MODES = [["ok", "Healthy"], ["slow", "Slow"], ["down", "Broken"]] as const;
type Mode = (typeof MODES)[number][0];

export function PracticeSwitch({ id, mode, name }: { id: string; mode: Mode; name: string }) {
  const [shown, show] = useOptimistic(mode);
  const [, start] = useTransition();
  return (
    <div role="group" aria-label={`Practice switch for ${name}`} className="inline-flex rounded-full bg-white/55 p-1">
      {MODES.map(([m, label]) => (
        <button key={m} type="button" aria-pressed={shown === m} className={`min-h-9 rounded-full px-3.5 text-sm font-medium transition-colors ${shown === m ? "bg-ink text-white" : "text-ink hover:bg-white/70"}`} onClick={() => start(async () => { show(m); await setPractice(id, m); })}>{label}</button>
      ))}
    </div>
  );
}
