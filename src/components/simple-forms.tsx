"use client";

import { useActionState, useState } from "react";
import { addChannel, logIn, register, saveStatusPage, type Reply } from "@/server/actions";
import { Field, Said, Submit } from "./form";

export function DoorForm({ mode, note }: { mode: "login" | "register"; note?: string }) {
  const [reply, act] = useActionState<Reply, FormData>(mode === "login" ? logIn : register, note ? { error: note } : {});
  return (
    <form action={act} className="space-y-5">
      <Said reply={reply} />
      {mode === "register" && <Field label="Your name or studio"><input name="name" className="field" autoComplete="organization" required maxLength={60} defaultValue={reply.values?.name} /></Field>}
      <Field label="Email"><input name="email" type="email" className="field" autoComplete="email" required defaultValue={reply.values?.email} /></Field>
      <Field label="Password" hint={mode === "register" ? "At least 10 characters." : undefined}><input name="password" type="password" className="field" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "register" ? 10 : undefined} /></Field>
      <Submit className="pill pill-ink w-full">{mode === "login" ? "Log in" : "Create account"}</Submit>
    </form>
  );
}

const KINDS = {
  discord: ["Discord", "https://discord.com/api/webhooks/…", "In Discord: Channel settings, Integrations, Webhooks, Copy webhook URL."],
  slack: ["Slack", "https://hooks.slack.com/services/…", "In Slack: create an app with Incoming Webhooks and copy its address."],
  webhook: ["Webhook", "https://example.com/hooks/uptime", "We send signed JSON to this address, so your own code can react."],
} as const;
type Kind = keyof typeof KINDS;

export function ChannelForm() {
  const [reply, act] = useActionState<Reply, FormData>(addChannel, {});
  const [kind, setKind] = useState<Kind>("discord");
  const v = reply.values;
  return (
    <form action={act} className="space-y-5">
      <Said reply={reply} />
      <input type="hidden" name="kind" value={kind} />
      <div role="group" aria-label="Where to send alerts" className="inline-flex rounded-full bg-air p-1">
        {(Object.keys(KINDS) as Kind[]).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`min-h-10 rounded-full px-4 text-[15px] font-medium ${kind === k ? "bg-ink text-white" : "hover:bg-white"}`}>{KINDS[k][0]}</button>)}
      </div>
      <Field label="Name"><input name="name" className="field" required maxLength={60} defaultValue={v?.name} placeholder="Team channel" /></Field>
      <Field label="Webhook address" hint={KINDS[kind][2]}><input name="url" className="field" required maxLength={500} autoCapitalize="none" spellCheck={false} defaultValue={v?.url} placeholder={KINDS[kind][1]} /></Field>
      <Submit busy="Connecting…">Connect</Submit>
    </form>
  );
}

export function StatusForm({ title, slug }: { title: string; slug: string }) {
  const [reply, act] = useActionState<Reply, FormData>(saveStatusPage, {});
  return (
    <form action={act} key={JSON.stringify(reply.values)} className="space-y-5">
      <Said reply={reply} />
      <Field label="Page title"><input name="statusTitle" className="field" required maxLength={60} defaultValue={reply.values?.statusTitle ?? title} /></Field>
      <Field label="Link" hint="Letters, numbers and dashes. Old links stop working when you change it."><span className="flex items-center gap-2"><span className="text-soft">/status/</span><input name="statusSlug" className="field" required maxLength={40} autoCapitalize="none" spellCheck={false} defaultValue={reply.values?.statusSlug ?? slug} /></span></Field>
      <Submit busy="Saving…">Save</Submit>
    </form>
  );
}
