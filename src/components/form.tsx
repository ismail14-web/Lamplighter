"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

export function Submit({ children, className = "pill pill-ink", busy = "One moment…" }: { children: React.ReactNode; className?: string; busy?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending}>{pending ? busy : children}</button>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block cursor-auto">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-sm text-soft">{hint}</span>}
    </label>
  );
}

export function Said({ reply }: { reply: { error?: string; done?: string } }) {
  return (
    <div aria-live="polite" className="empty:mb-0!">
      {reply.error && <p className="rounded-2xl bg-[#fadfd9] px-4 py-3 text-[15px] text-dark">{reply.error}</p>}
      {reply.done && <p className="rounded-2xl bg-[#dcf0e8] px-4 py-3 text-[15px] text-lit">{reply.done}</p>}
    </div>
  );
}

/** Asks once more before doing something that can't be undone. */
export function Sure({ action, ask, yes, children }: { action: () => Promise<void>; ask: string; yes: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" className="pill pill-air" onClick={() => setOpen(true)}>{children}</button>;
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-[15px]">{ask}</span>
      <Submit className="pill bg-dark text-white hover:bg-[#7f1f16]">{yes}</Submit>
      <button type="button" autoFocus className="pill pill-air" onClick={() => setOpen(false)}>Keep it</button>
    </form>
  );
}
