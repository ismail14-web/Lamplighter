import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { PracticeSwitch } from "@/components/practice";
import { lookOf, StateChip } from "@/components/state";
import { Street } from "@/components/street";
import { Trend } from "@/components/trend";
import { At } from "@/components/when";
import { clock, headline, percent, span, uptime } from "@/lib/numbers";
import { point } from "@/lib/view";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { incidentsOf, sitesOf, weeks } from "@/server/queries";

export const metadata: Metadata = { title: "Street" };

/** Each point covers 24 hours and is named after the day those hours end on. */
const DAY_END = 23 * 3_600_000;

function Change({ now, last, better, unit }: { now: number | null; last: number | null; better: "less" | "more"; unit: (n: number) => string }) {
  if (now === null || last === null) return <p className="text-soft">Nothing to compare with yet.</p>;
  const d = now - last;
  const text = unit(Math.abs(d));
  if (/^0(\.0+)?\D*$/.test(text) || d === 0) return <p className="text-soft">Same as last week</p>;
  return <p className={(better === "less") === d < 0 ? "text-lit" : "text-dark"}>{text} {d < 0 ? "less" : "more"} than last week</p>;
}

export default async function Overview() {
  const user = await requireUser();
  const db = await getDb();
  const sites = await sitesOf(db, user.id);
  const ids = sites.map((s) => s.id);
  const [w, recent] = await Promise.all([weeks(db, ids, clock()), incidentsOf(db, ids, { limit: 4 })]);
  const practice = sites.filter((s) => s.practice);
  const up = uptime(w.nowTotal.checks, w.nowTotal.fails);
  const upBefore = uptime(w.lastTotal.checks, w.lastTotal.fails);

  return (
    <>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-5">
        <h1 className="max-w-3xl text-4xl leading-[1.05] sm:text-6xl">{headline(sites)}</h1>
        <div className="flex gap-2">
          <a href={`/status/${user.statusSlug}`} target="_blank" className="pill pill-air">Status page <Icon name="open" size={16} /></a>
          <Link href="/sites/new" className="pill pill-ink"><Icon name="plus" size={18} /> Add a site</Link>
        </div>
      </header>

      {sites.length === 0 ? (
        <section className="sky on-dusk rounded-card px-8 py-20 text-center">
          <h2 className="text-3xl">Light your first lamp</h2>
          <p className="mx-auto mt-3 max-w-md text-white/85">Add a website and Lamplighter will visit it around the clock, then tell you the moment it stops answering.</p>
          <Link href="/sites/new" className="pill pill-glow mt-7">Add a site</Link>
        </section>
      ) : (
        <>
          <section aria-label="Your sites" className="sky overflow-hidden rounded-card">
            <Street lamps={sites.map((s) => ({ id: s.id, name: s.name, look: lookOf(s), ms: s.lastMs, slowMs: s.slowMs, recent: s.recent, hint: s.failStreak > 0 && s.state !== "down" ? "Checking again…" : undefined }))} />
          </section>
          <p className="mt-3 mb-6 px-2 text-sm text-soft">Each ray is one check, newest at the top. Longer rays are slower answers, coral ones failed.</p>

          <div className="grid gap-4 lg:grid-cols-12">
            <section className="card lg:col-span-6">
              <h2 className="mb-1 text-2xl">How fast your sites answer</h2>
              <Trend points={w.now.map((b, i) => ({ ...point(b), t: b.t + DAY_END, before: w.last[i].ms }))} format="day" axis="weekday" label="Average answer time per day, this week and last week" now="This week" before="Last week" height={190} />
            </section>
            <section className="hue hue-2 flex flex-col justify-between gap-6 rounded-card p-6 lg:col-span-3">
              <h2 className="text-2xl">Up this week</h2>
              <div>
                <p className="figure text-6xl xl:text-7xl">{percent(up)}</p>
                <div className="mt-3 w-fit rounded-full bg-white/70 px-3 py-1 text-sm font-medium"><Change now={up} last={upBefore} better="more" unit={(n) => `${n.toFixed(2)} points`} /></div>
              </div>
            </section>
            <section className="hue hue-1 flex flex-col justify-between gap-6 rounded-card p-6 lg:col-span-3">
              <h2 className="text-2xl">Time in the dark</h2>
              <div>
                <p className="figure text-6xl xl:text-7xl">{w.nowDown ? span(w.nowDown) : "None"}</p>
                <div className="mt-3 w-fit rounded-full bg-white/70 px-3 py-1 text-sm font-medium"><Change now={w.nowDown} last={w.lastDown} better="less" unit={(n) => (n < 1000 ? "0" : span(n))} /></div>
              </div>
            </section>

            {practice.length > 0 && (
              <section className="hue hue-0 rounded-card p-6 lg:col-span-6">
                <h2 className="text-2xl">Break something</h2>
                <p className="mt-1 mb-4 max-w-md">These sites are pretend. Break one and watch its lamp go out after two failed checks, about five seconds apart.</p>
                <ul className="space-y-2">
                  {practice.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{s.name}</span><PracticeSwitch id={s.id} mode={s.practice!} name={s.name} /></li>)}
                </ul>
              </section>
            )}
            <section className={`card ${practice.length ? "lg:col-span-6" : "lg:col-span-12"}`}>
              <div className="mb-3 flex items-baseline justify-between"><h2 className="text-2xl">Latest incidents</h2><Link href="/incidents" className="text-[15px] font-medium text-plum underline-offset-4 hover:underline">See all</Link></div>
              {recent.length === 0 ? <p className="py-6 text-soft">Nothing has gone wrong so far.</p> : (
                <ul className="divide-y divide-line">
                  {recent.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-4 py-3">
                      <div className="min-w-0"><Link href={`/sites/${i.monitorId}`} className="font-medium underline-offset-4 hover:underline">{i.site}</Link><p className="truncate text-sm text-soft">{i.cause}</p></div>
                      <div className="shrink-0 text-right text-sm">{i.resolvedAt ? <span className="font-medium tabular-nums">{span(i.resolvedAt.getTime() - i.startedAt.getTime())}</span> : <StateChip look="down" />}<p className="text-soft"><At t={i.startedAt.getTime()} format="day" /></p></div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
