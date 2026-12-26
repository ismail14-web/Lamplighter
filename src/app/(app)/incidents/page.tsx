import type { Metadata } from "next";
import { IncidentCard } from "@/components/incident";
import { incidentView } from "@/lib/view";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { incidentsOf, sitesOf } from "@/server/queries";

export const metadata: Metadata = { title: "Incidents" };

export default async function Incidents() {
  const user = await requireUser();
  const db = await getDb();
  const list = await incidentsOf(db, (await sitesOf(db, user.id)).map((s) => s.id), { limit: 100 });
  const open = list.filter((i) => !i.resolvedAt);
  const past = list.filter((i) => i.resolvedAt);
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-7 text-4xl sm:text-5xl">Incidents</h1>
      {list.length === 0 && <p className="card text-soft">Nothing has gone wrong so far. When a site stops answering, the story of it appears here.</p>}
      {open.length > 0 && <section className="mb-9 space-y-4"><h2 className="px-1 text-2xl">Happening now</h2>{open.map((i) => <IncidentCard key={i.id} i={incidentView(i)} />)}</section>}
      {past.length > 0 && <section className="space-y-4"><h2 className="px-1 text-2xl">Solved</h2>{past.map((i) => <IncidentCard key={i.id} i={incidentView(i)} />)}</section>}
    </div>
  );
}
