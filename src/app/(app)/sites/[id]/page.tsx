import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DayBars } from "@/components/day-bars";
import { Submit } from "@/components/form";
import { Icon } from "@/components/icons";
import { IncidentCard } from "@/components/incident";
import { Lamp } from "@/components/lamp";
import { PracticeSwitch } from "@/components/practice";
import { lookOf, StateChip } from "@/components/state";
import { Trend } from "@/components/trend";
import { Ago, At, Since } from "@/components/when";
import { clock, percent, uptime } from "@/lib/numbers";
import { incidentView, point } from "@/lib/view";
import { checkNow, pauseSite } from "@/server/actions";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { days, incidentsOf, isRange, latest, series, siteOf, total, type Range } from "@/server/queries";

export const metadata: Metadata = { title: "Site" };
const RANGES: [Range, string][] = [["24h", "24 hours"], ["7d", "7 days"], ["30d", "30 days"]];

export default async function SitePage({ params, searchParams }: PageProps<"/sites/[id]">) {
  const user = await requireUser();
  const db = await getDb();
  const m = await siteOf(db, user.id, (await params).id);
  if (!m) notFound();
  const asked = (await searchParams).range;
  const range: Range = isRange(asked) ? asked : "24h";
  const now = clock();
  const [line, last24, per, last, events] = await Promise.all([series(db, m.id, range, now), series(db, m.id, "24h", now), days(db, [m.id], 90, now), latest(db, m.id, 48), incidentsOf(db, [m.id], { limit: 10 })]);
  const bars = per.get(m.id)!;
  const sum = total(line);
  const look = lookOf(m);
  const figures = [["24 hours", total(last24)], ["7 days", total(bars.slice(-7))], ["30 days", total(bars.slice(-30))], ["90 days", total(bars)]] as const;
  const certDays = m.certExpiresAt ? Math.floor((m.certExpiresAt.getTime() - now) / 86_400_000) : null;

  return (
    <>
      <Link href="/overview" className="mb-4 inline-flex items-center gap-2 text-soft hover:text-ink"><Icon name="back" size={18} />Street</Link>
      <section className="sky on-dusk flex flex-wrap items-center gap-x-8 gap-y-4 rounded-card p-6 sm:p-8">
        <Lamp look={look} recent={last.map((c): [boolean, number] => [c.ok, c.ms]).reverse()} slowMs={m.slowMs} post={false} className="w-40 shrink-0 sm:w-48" />
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="text-4xl sm:text-5xl">{m.name}</h1>
          <p className="mt-2 truncate text-white/85">{m.practice ? "Practice site" : m.url}</p>
          <p className="mt-4 flex flex-wrap items-center gap-3">
            <StateChip look={look} onDusk />
            {look !== "new" && <span>for <Since t={m.stateSince.getTime()} /></span>}
            {m.failStreak > 0 && m.state !== "down" && <span className="text-glow">A check failed. Looking again…</span>}
          </p>
          {m.state === "down" && !m.paused && m.lastError && <p className="mt-2">{m.lastError}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {!m.paused && <form action={checkNow.bind(null, m.id)}><Submit className="pill pill-glow" busy="Checking…">Check now</Submit></form>}
          <form action={pauseSite.bind(null, m.id, !m.paused)}><Submit className="pill pill-ghost">{m.paused ? "Resume" : "Pause"}</Submit></form>
          <Link href={`/sites/${m.id}/edit`} className="pill pill-ghost">Edit</Link>
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <section className="card lg:col-span-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-2xl">Answer time</h2><p className="text-sm text-soft">{sum.ms === null ? "Nothing measured yet" : `${sum.ms} ms on average. Coral marks are failed checks.`}</p></div>
            <nav aria-label="Time range" className="inline-flex rounded-full bg-air p-1">
              {RANGES.map(([r, l]) => <Link key={r} href={`/sites/${m.id}?range=${r}`} scroll={false} aria-current={r === range ? "true" : undefined} className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${r === range ? "bg-ink text-white" : "hover:bg-white"}`}>{l}</Link>)}
            </nav>
          </div>
          <Trend key={range} points={line.map(point)} format="full" axis={range === "24h" ? "hour" : "day"} label={`Answer time of ${m.name}`} height={230} />
        </section>
        <section className={`hue hue-${m.hue} flex flex-col rounded-card p-6 lg:col-span-4`}>
          <h2 className="mb-3 text-2xl">Time up</h2>
          <dl className="flex flex-1 flex-col justify-around divide-y divide-ink/15">
            {figures.map(([l, t]) => <div key={l} className="flex items-baseline justify-between py-2.5"><dt>{l}</dt><dd className="figure text-4xl">{percent(uptime(t.checks, t.fails))}</dd></div>)}
          </dl>
          {now - m.createdAt.getTime() < 89 * 86_400_000 && <p className="mt-3 text-sm">Watched since <At t={m.createdAt.getTime()} format="day" /></p>}
        </section>
        <section className="card lg:col-span-12">
          <h2 className="mb-4 text-2xl">Last 90 days</h2>
          <DayBars days={bars} name={m.name} />
        </section>
        {m.practice && (
          <section className="hue hue-0 flex flex-wrap items-center justify-between gap-4 rounded-card p-6 lg:col-span-12">
            <p className="max-w-lg"><strong className="font-medium">This site is pretend.</strong> Break it and its lamp goes out after two failed checks, about five seconds apart.</p>
            <PracticeSwitch id={m.id} mode={m.practice} name={m.name} />
          </section>
        )}
        <section className="card lg:col-span-5">
          <h2 className="mb-3 text-2xl">Latest checks</h2>
          {last.length === 0 ? <p className="text-soft">The first one is on its way.</p> : (
            <ul className="divide-y divide-line text-[15px]">
              {last.slice(0, 8).map((c) => <li key={c.id} className="flex justify-between gap-4 py-2.5"><span className="text-soft"><Ago t={c.at.getTime()} /></span><span className={`text-right tabular-nums ${c.ok ? "" : "text-dark"}`}>{c.ok ? `${c.ms} ms` : c.error}</span></li>)}
            </ul>
          )}
          {certDays !== null && <p className={`mt-3 border-t border-line pt-4 text-[15px] ${certDays < 14 ? "text-dark" : "text-soft"}`}>{certDays < 0 ? "The security certificate has expired" : <>Security certificate is valid until <At t={m.certExpiresAt!.getTime()} format="day" /> ({certDays} days left)</>}</p>}
        </section>
        <section className="space-y-4 lg:col-span-7" aria-label="Incidents">
          {events.length === 0 ? <div className="card h-full"><h2 className="text-2xl">Incidents</h2><p className="mt-3 text-soft">None so far.</p></div> : events.map((e) => <IncidentCard key={e.id} i={incidentView(e)} own />)}
        </section>
      </div>
    </>
  );
}
