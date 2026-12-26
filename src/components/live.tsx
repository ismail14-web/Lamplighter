"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { LiveEvent } from "@/server/live";

type Toast = { key: number; type: "down" | "up"; name: string };

/** Keeps the open page current and announces lamps going out or coming back. */
export function Live() {
  const router = useRouter();
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const gone = new Set<ReturnType<typeof setTimeout>>();
    let lost = false;
    // Several checks often land together; one refresh covers them all.
    const refresh = () => { timer ??= setTimeout(() => { timer = undefined; router.refresh(); }, 400); };
    const source = new EventSource("/api/live");
    source.onerror = () => { lost = true; };
    source.onopen = () => { if (lost) refresh(); lost = false; };
    source.onmessage = (m) => {
      const e = JSON.parse(m.data) as LiveEvent;
      if (e.type === "down" || e.type === "up") {
        const toast: Toast = { key: Date.now() + Math.random(), type: e.type, name: e.name };
        setToasts((l) => [...l.slice(-2), toast]);
        gone.add(setTimeout(() => setToasts((l) => l.filter((t) => t.key !== toast.key)), 7000));
      }
      refresh();
    };
    return () => { source.close(); clearTimeout(timer); gone.forEach(clearTimeout); };
  }, [router]);
  return (
    <div aria-live="assertive" className="pointer-events-none fixed right-4 bottom-24 z-50 flex flex-col items-end gap-2 md:bottom-6">
      {toasts.map((t) => (
        <p key={t.key} className="arrive flex items-center gap-3 rounded-full bg-night py-3 pr-6 pl-4 text-white shadow-xl">
          <i className={`size-3 rounded-full ${t.type === "up" ? "bg-glow shadow-[0_0_14px_4px_#ffc76699]" : "bg-[#ff8d78]"}`} />
          {t.type === "up" ? `${t.name} is lit again` : `${t.name} went dark`}
        </p>
      ))}
    </div>
  );
}

/** For public pages: a quiet refresh every minute while someone is looking. */
export function Refresh({ every = 60_000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) router.refresh(); }, every);
    return () => clearInterval(id);
  }, [router, every]);
  return null;
}
