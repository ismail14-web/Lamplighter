"use client";

import { useActionState } from "react";
import type { Reply } from "@/server/actions";
import { Field, Said, Submit } from "./form";

export type SiteValues = { name: string; url: string; method: string; expect: string; keyword: string; intervalS: string; timeoutMs: string; slowMs: string; hue: string; isPublic: string };
const EVERY = [["30", "Every 30 seconds"], ["60", "Every minute"], ["300", "Every 5 minutes"], ["900", "Every 15 minutes"], ["3600", "Every hour"]];

export function SiteForm({ action, start, practice = false, submit }: { action: (r: Reply, f: FormData) => Promise<Reply>; start: SiteValues; practice?: boolean; submit: string }) {
  const [reply, act] = useActionState(action, {});
  const v: SiteValues = reply.values ? { ...start, isPublic: "", ...reply.values } : start;
  return (
    // The key brings back what was typed when the server says no.
    <form action={act} key={JSON.stringify(reply.values)} className="space-y-6">
      <Said reply={reply} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name"><input name="name" className="field" defaultValue={v.name} required maxLength={60} placeholder="My shop" /></Field>
        <Field label="Check it"><select name="intervalS" className="field" defaultValue={v.intervalS}>{EVERY.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select></Field>
      </div>
      <Field label="Web address" hint={practice ? "This is a practice site, so its address is made up." : undefined}><input name="url" className="field" defaultValue={v.url} readOnly={practice} required maxLength={500} inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="https://example.com" /></Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Colour</legend>
        <div className="flex gap-3">
          {["Sunset", "Dusk", "Mint", "Rose", "Morning", "Meadow"].map((n, i) => (
            <label key={n} title={n} className={`hue hue-${i} size-11 rounded-full ring-offset-2 ring-offset-card has-checked:ring-2 has-checked:ring-ink has-focus-visible:ring-2 has-focus-visible:ring-plum`}>
              <input type="radio" name="hue" value={i} defaultChecked={v.hue === String(i)} className="sr-only" /><span className="sr-only">{n}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex w-fit items-center gap-3"><input type="checkbox" name="isPublic" defaultChecked={v.isPublic === "on"} className="size-5 accent-plum" />Show on my public status page</label>
      <details className="rounded-3xl bg-air/70 p-5" open={/answer|slow|wait/i.test(reply.error ?? "") || undefined}>
        <summary className="font-medium">What counts as healthy</summary>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field label="Expected answer" hint="2xx means any success, or give an exact code like 204."><input name="expect" className="field" defaultValue={v.expect} required /></Field>
          <Field label="Words that must be on the page" hint="Optional. Catches pages that load but are broken."><input name="keyword" className="field" defaultValue={v.keyword} maxLength={200} /></Field>
          <Field label="Call it slow after (ms)"><input name="slowMs" type="number" min={50} max={30000} className="field" defaultValue={v.slowMs} required /></Field>
          <Field label="Give up after (ms)"><input name="timeoutMs" type="number" min={1000} max={30000} className="field" defaultValue={v.timeoutMs} required /></Field>
          <Field label="Request type" hint="HEAD is lighter, but some sites don't support it."><select name="method" className="field" defaultValue={v.method}><option>GET</option><option>HEAD</option></select></Field>
        </div>
      </details>
      <Submit busy="Saving…">{submit}</Submit>
    </form>
  );
}
