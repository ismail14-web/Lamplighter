import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { DayBars } from "@/components/day-bars";
import { Refresh } from "@/components/live";
import { StateChip } from "@/components/state";
import { Ago, At } from "@/components/when";
import { percent, span, uptime } from "@/lib/numbers";
import { getDb } from "@/server/db";
import { statusPage, total } from "@/server/queries";

export const dynamic = "force-dynamic";
const load = cache(async (slug: string) => statusPage(await getDb(), slug));

export async function generateMetadata({ params }: PageProps<"/status/[slug]">): Promise<Metadata> {
  const page = await load((await params).slug);
  return { title: page ? page.title : "Not found", description: page ? `Is everything working at ${page.title}? See for yourself.` : undefined };
}

export default async function PublicStatus({ params }: PageProps<"/status/[slug]">) {
  const page = await load((await params).slug);
  if (!page) notFound();
  const down = page.sites.filter((s) => s.state === "down");
  const slow = page.sites.filter((s) => s.state === "slow");
  const seen = Math.max(0, ...page.sites.map((s) => s.lastCheckAt?.getTime() ?? 0));
  const message = !page.sites.length ? "Nothing to show yet" : down.length === page.sites.length && down.length > 1 ? "Everything is down right now" : down.length ? `${down.map((s) => s.name).join(" and ")} ${down.length === 1 ? "is" : "are"} down` : slow.length ? "Everything works, a bit slowly" : "Everything is working";
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
      <Refresh />
      <header className="sky rounded-card px-7 pt-8 pb-9 sm:px-10 sm:pt-10 sm:pb-12">
        <p className="font-medium">{page.title}</p>
        <h1 className="mt-14 text-4xl leading-tight sm:text-6xl">{message}</h1>
        {seen > 0 && <p className="mt-4 text-white/85">Last checked <Ago t={seen} /></p>}
      </header>
      <main className="mt-4 space-y-4">
        {page.sites.map((s) => {
          const t = total(s.days);
          return (
            <section key={s.id} className="card">
              <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-2xl">{s.name}</h2><StateChip look={s.state} /></div>
              <DayBars days={s.days} name={s.name} />
              <p className="mt-2.5 flex justify-between text-sm text-soft"><span className="max-sm:hidden">90 days ago</span><span className="sm:hidden">45 days ago</span><span className="font-medium text-ink">{percent(uptime(t.checks, t.fails))} up over 90 days</span><span>Today</span></p>
            </section>
          );
        })}
        <section className="card">
          <h2 className="mb-2 text-2xl">The last two weeks</h2>
          {page.events.length === 0 ? <p className="text-soft">No outages.</p> : (
            <ul className="divide-y divide-line">
              {page.events.map((e) => (
                <li key={e.id} className="py-4">
                  <p className="font-medium">{e.site} {e.resolvedAt ? `was unreachable for ${span(e.resolvedAt.getTime() - e.startedAt.getTime())}` : "is unreachable"}</p>
                  <p className="text-sm text-soft">{e.resolvedAt ? "" : "Since "}<At t={e.startedAt.getTime()} /></p>
                  {e.notes.map((n) => <p key={n.id} className="mt-2.5 border-l-2 border-line pl-4 whitespace-pre-line">{n.body}<span className="block text-sm text-soft"><At t={n.at.getTime()} /></span></p>)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <footer className="py-8 text-center text-sm text-soft">Watched by <Link href="/" className="font-medium text-ink underline-offset-4 hover:underline">Lamplighter</Link></footer>
    </div>
  );
}
