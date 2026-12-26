import type { Metadata } from "next";
import { Submit } from "@/components/form";
import { Icon } from "@/components/icons";
import { StatusForm } from "@/components/simple-forms";
import { setPublic } from "@/server/actions";
import { requireUser } from "@/server/auth";
import { getDb } from "@/server/db";
import { sitesOf } from "@/server/queries";

export const metadata: Metadata = { title: "Status page" };

export default async function StatusSettings() {
  const user = await requireUser();
  const sites = await sitesOf(await getDb(), user.id);
  return (
    <>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-4xl sm:text-5xl">Status page</h1><p className="mt-3 max-w-xl text-soft">A public page your visitors can check. It shows names and history, never addresses or error details.</p></div>
        <a href={`/status/${user.statusSlug}`} target="_blank" className="pill pill-ink">Open the page <Icon name="open" size={16} /></a>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="card sm:p-8"><h2 className="mb-5 text-2xl">Title and link</h2><StatusForm title={user.statusTitle} slug={user.statusSlug} /></section>
        <section className="card sm:p-8">
          <h2 className="mb-3 text-2xl">What visitors see</h2>
          {sites.length === 0 && <p className="text-soft">Add a site first.</p>}
          <ul className="divide-y divide-line">
            {sites.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                <span><span className="font-medium">{s.name}</span><span className="block text-sm text-soft">{s.paused ? "Hidden while paused" : s.isPublic ? "Visible to everyone" : "Hidden"}</span></span>
                <form action={setPublic.bind(null, s.id, !s.isPublic)}><Submit className="pill pill-air" busy="Saving…">{s.isPublic ? "Hide" : "Show"}</Submit></form>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
