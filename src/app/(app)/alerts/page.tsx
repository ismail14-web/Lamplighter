import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Submit, Sure } from "@/components/form";
import { ChannelForm } from "@/components/simple-forms";
import { Ago } from "@/components/when";
import { removeChannel, testChannel } from "@/server/actions";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { channels } from "@/server/schema";

export const metadata: Metadata = { title: "Alerts" };
const KIND = { discord: "Discord", slack: "Slack", webhook: "Webhook" };

export default async function Alerts() {
  const user = await requireUser();
  const list = await (await getDb()).select().from(channels).where(eq(channels.userId, user.id)).orderBy(desc(channels.createdAt));
  return (
    <>
      <h1 className="mb-3 text-4xl sm:text-5xl">Alerts</h1>
      <p className="mb-7 max-w-xl text-soft">When a site fails twice in a row we send one message here, and one more when it recovers.</p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="card sm:p-8"><h2 className="mb-5 text-2xl">Connect a place</h2><ChannelForm /></section>
        <section className="space-y-4" aria-label="Connected places">
          {list.length === 0 && <p className="hue hue-4 rounded-card p-8">Nothing connected yet, so you&apos;ll only see outages here on the site.</p>}
          {list.map((c) => (
            <article key={c.id} className="card">
              <h2 className="text-2xl">{c.name}</h2>
              <p className="mt-1 text-soft">{KIND[c.kind]} · {new URL(c.url).hostname}</p>
              <p className={`mt-2 text-[15px] ${c.lastError ? "text-dark" : "text-soft"}`}>{c.lastAt ? <>{c.lastError ? `Last message failed: ${c.lastError}` : "Last message arrived"}, <Ago t={c.lastAt.getTime()} /></> : "Nothing sent yet"}</p>
              {c.kind === "webhook" && <details className="mt-3 text-[15px]"><summary className="w-fit font-medium text-plum">Signing secret</summary><p className="mt-2 text-soft">Each request carries an x-lamplighter-signature header: sha256= followed by the HMAC of the body, using this secret.</p><code className="mt-2 block rounded-xl bg-air p-3 break-all">{c.secret}</code></details>}
              <div className="mt-4 flex flex-wrap gap-2"><form action={testChannel.bind(null, c.id)}><Submit className="pill pill-ink" busy="Sending…">Send a test</Submit></form><Sure action={removeChannel.bind(null, c.id)} ask="Stop sending here?" yes="Disconnect">Disconnect</Sure></div>
            </article>
          ))}
        </section>
      </div>
    </>
  );
}
